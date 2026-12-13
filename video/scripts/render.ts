// Renderiza un guion JSON (validado con zod) a MP4 en salida/.
// Uso: npm run render -- <ruta/al/guion.json> [--estimar | --solo-imagenes | --limpiar]
// --estimar: valida, estima duración, imágenes por generar y coste, y sale sin gastar nada.
// --solo-imagenes: genera las imágenes y un mosaico por orientación en salida/revision/ para revisarlas, sin voz ni video.
// --limpiar: borra de la caché las imágenes generadas que ya no usa ningún guion con el mismo id.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {z} from 'zod';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {estilo} from '../src/estilo.ts';
import {esquemaGuion, type GuionHistoria, type GuionReels, type GuionResumen} from '../src/esquema.ts';
import {expandirPersonajes, generarImagen, prepararProveedores, promptCompleto} from './imagenes.ts';
import {AUDIO, VIDEO, contarSignos, estimarSegundos, huerfanas, listarMedios, listarOpcional, plataformasPara, rotar, segundosFijosPorEscena, versionesDe} from './recursos.ts';

const dirVideo = path.resolve(import.meta.dirname, '..');
const dirPublic = path.join(dirVideo, 'public');
const salida = path.resolve(dirVideo, '..', 'salida');
const python = path.resolve(dirVideo, '..', 'venv', 'Scripts', 'python.exe');

const arg = process.argv[2];
const soloEstimar = process.argv.includes('--estimar');
const soloImagenes = process.argv.includes('--solo-imagenes');
const limpiar = process.argv.includes('--limpiar');
if (!arg || arg.startsWith('--')) {
  console.error('Uso: npm run render -- <guion.json> [--estimar | --solo-imagenes | --limpiar]');
  process.exit(1);
}
// npm cambia el cwd a video/: resolver contra la carpeta desde donde se llamó.
const rutaGuion = path.resolve(process.env.INIT_CWD ?? process.cwd(), arg);

const leerGuion = (ruta: string) => {
  const leido = esquemaGuion.safeParse(JSON.parse(fs.readFileSync(ruta, 'utf8')));
  if (!leido.success) {
    console.error(`Guion inválido (${ruta}):\n${z.prettifyError(leido.error)}`);
    process.exit(1);
  }
  return leido.data;
};
const guion = leerGuion(rutaGuion);

/** Un video a renderizar: composición + props + archivo de salida. */
type Trabajo = {id: 'Reel' | 'Narrado' | 'NarradoHorizontal'; inputProps: Record<string, unknown>; nombre: string; descripcion: string};
type Orientacion = 'vertical' | 'horizontal';

const trabajosReels = (g: GuionReels): Trabajo[] => {
  // De una carpeta, el item i toma el archivo i de la lista rotada: un lote alterna fondos y pistas.
  const elegir = (ruta: string, extensiones: string[], i: number) => {
    const lista = rotar(listarMedios(dirPublic, ruta, extensiones), g.prefijo);
    return lista[i % lista.length];
  };
  return g.items.map((item, i) => ({
    id: 'Reel',
    nombre: `${g.prefijo}_${String(i + 1).padStart(2, '0')}.mp4`,
    descripcion: `"${item.texto}"`,
    inputProps: {
      texto: item.texto,
      fondo: elegir(item.fondo ?? g.fondo, VIDEO, i),
      musica: elegir(item.musica ?? g.musica, AUDIO, i),
      duracionMax: g.duracionMax,
    },
  }));
};

/** Escena con voz antes de resolver imágenes y audio. */
type EscenaPlana = {
  tipo: 'imagen' | 'portada' | 'capitulo';
  texto: string;
  imagen?: string;
  prompt?: string;
  titulo?: string;
  subtitulo?: string;
};

const escenasHistoria = (g: GuionHistoria): EscenaPlana[] => g.escenas.map((e) => ({tipo: 'imagen', ...e}));

const escenasResumen = (g: GuionResumen): EscenaPlana[] => [
  {tipo: 'portada', texto: g.libro.intro, imagen: g.libro.portada, titulo: g.libro.titulo, subtitulo: g.libro.autor},
  ...g.capitulos.flatMap((c, i): EscenaPlana[] => {
    const etiqueta = `${estilo.tarjetas.etiquetaCapitulo[g.idioma]} ${i + 1}`;
    return [
      {tipo: 'capitulo', texto: `${etiqueta}. ${c.titulo}`, titulo: c.titulo, subtitulo: etiqueta},
      ...c.escenas.map((e): EscenaPlana => ({tipo: 'imagen', ...e})),
    ];
  }),
];

/** Genera voz + subtítulos (edge-tts) de todas las escenas; devuelve las rutas relativas a public/. */
const generarVoz = (g: GuionHistoria | GuionResumen, escenas: EscenaPlana[]) => {
  const carpeta = `generado/${g.id}_${g.idioma}`;
  const rutas = escenas.map((_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return {audio: `${carpeta}/${n}.mp3`, subtitulos: `${carpeta}/${n}.json`};
  });
  console.log(`Generando voz (${estilo.voz[g.idioma]}) para ${escenas.length} escena(s)...`);
  const tareas = {
    voz: estilo.voz[g.idioma],
    velocidad: estilo.voz.velocidad,
    escenas: escenas.map((e, i) => ({
      texto: e.texto,
      mp3: path.join(dirPublic, rutas[i].audio),
      json: path.join(dirPublic, rutas[i].subtitulos),
    })),
  };
  const r = spawnSync(python, [path.join(dirVideo, 'scripts', 'voz.py')], {
    input: JSON.stringify(tareas),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (r.status !== 0) throw new Error(`Falló la generación de voz (código ${r.status ?? r.error?.message})`);
  return rutas;
};

/** Imagen de una escena en una orientación: ruta relativa a public/ y, si sale de un prompt, cómo generarla. */
type ImagenPlan = {relativa?: string; generar?: {prompt: string; tamano: {ancho: number; alto: number}; escena: number}};

/**
 * Decide la imagen de cada escena para una orientación: la dada o una generada desde el prompt.
 * Las generadas se guardan por id (compartidas entre idiomas) con un hash del prompt final:
 * si cambia el prompt, el personaje o el estilo, se regenera; si no, se reutiliza sin pagar.
 */
const planificarImagenes = (g: GuionHistoria | GuionResumen, escenas: EscenaPlana[], orientacion: Orientacion): ImagenPlan[] => {
  const tamano = estilo.imagenes[orientacion];
  return escenas.map((e, i): ImagenPlan => {
    if (e.imagen) {
      if (!fs.existsSync(path.join(dirPublic, e.imagen))) {
        throw new Error(`No existe la imagen de la escena ${i + 1}: ${path.join(dirPublic, e.imagen)}`);
      }
      return {relativa: e.imagen};
    }
    if (!e.prompt) return {}; // tarjeta de capítulo o portada sin imagen
    const expandido = expandirPersonajes(e.prompt, g.personajes);
    const prompt = g.ambientacion ? `${expandido.replace(/\.\s*$/, '')}. Setting: ${g.ambientacion}` : expandido;
    const hash = createHash('sha1').update(`${promptCompleto(prompt)}|${tamano.ancho}x${tamano.alto}|${estilo.imagenes.semilla}|${estilo.imagenes.pasos}`).digest('hex').slice(0, 10);
    return {relativa: `escenas/${g.id}/${String(i + 1).padStart(2, '0')}_${hash}.jpg`, generar: {prompt, tamano, escena: i + 1}};
  });
};

/**
 * Estima la duración antes de pagar imágenes. Avisa si se aleja más de un 15 % del objetivo
 * y dice en qué plataformas cabría cada orientación.
 */
const avisarDuracion = (g: GuionHistoria | GuionResumen, escenas: EscenaPlana[], orientaciones: Orientacion[]) => {
  const textos = escenas.map((e) => e.texto);
  const estimado = estimarSegundos(textos, g.idioma);
  const objetivo = g.duracionObjetivo;
  if (!objetivo) console.log(`Duración estimada: ~${Math.round(estimado)} s`);
  else {
    const fuera = Math.abs(estimado - objetivo) / objetivo > 0.15;
    const {porPalabra, porSigno} = estilo.voz.estimacion[g.idioma];
    const palabras = Math.round((objetivo - escenas.length * segundosFijosPorEscena(g.idioma) - contarSignos(textos) * porSigno) / porPalabra);
    console.log(
      `${fuera ? '⚠ ' : ''}Duración estimada: ~${Math.round(estimado)} s (objetivo ${objetivo} s)` +
        (fuera ? `: ajusta el texto a unas ${palabras} palabras` : ''),
    );
  }
  console.log(`Plataformas: ${orientaciones.map((o) => `${o} → ${plataformasPara(o, estimado)}`).join(', ')}`);
};

const escenasDe = (g: GuionHistoria | GuionResumen) => (g.formato === 'historia' ? escenasHistoria(g) : escenasResumen(g));
const orientacionesDe = (g: GuionHistoria | GuionResumen): Orientacion[] => (g.formato === 'resumen' ? g.orientaciones : ['vertical']);

/**
 * Borra de escenas/<id>/ las imágenes generadas que no usa ningún guion de la misma carpeta con ese id
 * (es y en comparten imágenes). Si algún guion de la carpeta no se puede leer, no borra nada.
 */
const limpiarCache = (g: GuionHistoria | GuionResumen) => {
  const carpetaGuiones = path.dirname(rutaGuion);
  const usadas = new Set<string>();
  for (const f of fs.readdirSync(carpetaGuiones).filter((f) => f.endsWith('.json'))) {
    let otro;
    try {
      otro = esquemaGuion.parse(JSON.parse(fs.readFileSync(path.join(carpetaGuiones, f), 'utf8')));
    } catch {
      throw new Error(`No se puede leer ${f}: no se limpia nada por si usa imágenes de "${g.id}"`);
    }
    if (otro.formato === 'reel' || otro.id !== g.id) continue;
    for (const o of orientacionesDe(otro)) {
      for (const p of planificarImagenes(otro, escenasDe(otro), o)) if (p.generar) usadas.add(path.basename(p.relativa!));
    }
  }
  const carpeta = path.join(dirPublic, 'escenas', g.id);
  const borrar = fs.existsSync(carpeta) ? huerfanas(fs.readdirSync(carpeta), usadas) : [];
  let bytes = 0;
  for (const f of borrar) {
    bytes += fs.statSync(path.join(carpeta, f)).size;
    fs.rmSync(path.join(carpeta, f));
  }
  console.log(`Caché de "${g.id}": ${borrar.length} imagen(es) sin uso borrada(s) (${(bytes / 1e6).toFixed(1)} MB); ${usadas.size} en uso.`);
};

/** Une las imágenes de una orientación en un mosaico (en orden de escena) para revisarlas de un vistazo. */
const crearMosaico = (g: GuionHistoria | GuionResumen, o: Orientacion, planes: ImagenPlan[]) => {
  const conImagen = planes.map((p, i) => ({p, escena: i + 1})).filter((x) => x.p.relativa);
  if (!conImagen.length) return;
  const [ancho, alto, columnas] = o === 'vertical' ? [300, 530, 8] : [480, 270, 4];
  const lista = path.join(os.tmpdir(), `misreels-mosaico-${process.pid}.txt`);
  fs.writeFileSync(lista, conImagen.map((x) => `file '${path.join(dirPublic, x.p.relativa!).replace(/\\/g, '/')}'\nduration 1\n`).join(''));
  const destino = path.join(salida, 'revision', `${g.id}_${o}.jpg`);
  fs.mkdirSync(path.dirname(destino), {recursive: true});
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lista, '-vf',
    `scale=${ancho}:${alto}:force_original_aspect_ratio=increase,crop=${ancho}:${alto},tile=${columnas}x${Math.ceil(conImagen.length / columnas)}`,
    '-frames:v', '1', destino], {stdio: ['ignore', 'inherit', 'inherit']});
  fs.rmSync(lista, {force: true});
  if (r.status !== 0) throw new Error(`ffmpeg no pudo crear el mosaico (${r.error?.message ?? `código ${r.status}`})`);
  console.log(`Mosaico ${o}: ${destino}\n  de izquierda a derecha y de arriba abajo: escenas ${conImagen.map((x) => x.escena).join(', ')}`);
};

const trabajosNarrados = async (g: GuionHistoria | GuionResumen): Promise<Trabajo[]> => {
  const escenas = escenasDe(g);
  const orientaciones = orientacionesDe(g);
  if (limpiar) {
    limpiarCache(g);
    process.exit(0);
  }
  const musica = rotar(listarMedios(dirPublic, g.musica, AUDIO), g.id);
  avisarDuracion(g, escenas, orientaciones);
  const imagenes = new Map(orientaciones.map((o) => [o, planificarImagenes(g, escenas, o)] as const));

  // imágenes primero: si falla un proveedor no se gasta tiempo en la voz.
  // El saldo de fal se consulta una sola vez, con el número de imágenes que de verdad faltan.
  const porGenerar = orientaciones.flatMap((o) => imagenes.get(o)!.filter((p) => p.generar).map((p) => ({...p, o})));
  const nuevas = porGenerar.filter((p) => !fs.existsSync(path.join(dirPublic, p.relativa!))).length;
  if (soloEstimar) {
    console.log(`Imágenes por generar: ${nuevas} de ${porGenerar.length} (~${(nuevas * estilo.imagenes.costoFalPorImagen).toFixed(3)} USD en fal)`);
    process.exit(0);
  }
  const estado = await prepararProveedores(nuevas);
  for (const p of porGenerar) {
    const usado = await generarImagen(p.generar!.prompt, p.generar!.tamano, path.join(dirPublic, p.relativa!), {estado});
    console.log(`  imagen ${p.generar!.escena} (${p.o}): ${usado === 'cache' ? 'reutilizada' : `generada con ${usado}`}`);
  }
  if (soloImagenes) {
    for (const o of orientaciones) crearMosaico(g, o, imagenes.get(o)!);
    process.exit(0);
  }
  const audios = generarVoz(g, escenas);

  // Efecto en cada transición (no en la primera escena); sin la carpeta sfx/ no suena nada.
  const {sfx} = estilo.narrado;
  const efectos = {
    imagen: rotar(listarOpcional(dirPublic, sfx.escena, AUDIO), g.id),
    capitulo: rotar(listarOpcional(dirPublic, sfx.capitulo, AUDIO), g.id),
  };
  const efectoDe = (e: EscenaPlana, i: number) => {
    const lista = e.tipo === 'portada' || i === 0 ? [] : efectos[e.tipo];
    return lista.length ? lista[i % lista.length] : undefined;
  };

  return orientaciones.map((o) => ({
    id: o === 'horizontal' ? 'NarradoHorizontal' : 'Narrado',
    nombre: g.formato === 'resumen' ? `${g.id}_${g.idioma}_${o}.mp4` : `${g.id}_${g.idioma}.mp4`,
    descripcion: `${escenas.length} escena(s), ${o}`,
    inputProps: {
      musica,
      escenas: escenas.map((e, i) => ({
        tipo: e.tipo,
        imagen: imagenes.get(o)![i].relativa,
        titulo: e.titulo,
        subtitulo: e.subtitulo,
        sfx: efectoDe(e, i),
        ...audios[i],
      })),
    },
  }));
};

let trabajos: Trabajo[];
try {
  trabajos = guion.formato === 'reel' ? trabajosReels(guion) : await trabajosNarrados(guion);
} catch (e) {
  console.error(`[error] ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
if (soloEstimar || soloImagenes || limpiar) {
  // reels: no hay imágenes ni voz que pagar ni caché que limpiar; solo qué se generaría
  for (const t of trabajos) console.log(`  ${t.nombre}: ${t.descripcion}`);
  process.exit(0);
}

console.log('Preparando bundle de Remotion...');
const serveUrl = await bundle({
  entryPoint: path.join(dirVideo, 'src', 'index.ts'),
  rootDir: dirVideo,
});
fs.mkdirSync(salida, {recursive: true});

const total = trabajos.length;
let exitos = 0;
console.log(`Se generarán ${total} video(s) desde ${rutaGuion}.\n`);

/** Lleva la mezcla al volumen de estilo.audio; el video se copia sin recodificar. */
const normalizarAudio = (entrada: string, destino: string) => {
  const {lufs, picoDb} = estilo.audio;
  const r = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-i', entrada, '-c:v', 'copy', '-af', `loudnorm=I=${lufs}:TP=${picoDb}:LRA=11`,
      '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', destino],
    {stdio: ['ignore', 'inherit', 'inherit']},
  );
  if (r.status !== 0) throw new Error(`ffmpeg no pudo normalizar el audio (${r.error?.message ?? `código ${r.status}`})`);
};

for (const [i, t] of trabajos.entries()) {
  console.log(`[${i + 1}/${total}] generando ${t.nombre}: ${t.descripcion}`);
  const temporal = path.join(os.tmpdir(), `misreels-${process.pid}-${t.nombre}`);
  try {
    const composition = await selectComposition({serveUrl, id: t.id, inputProps: t.inputProps});
    await renderMedia({composition, serveUrl, codec: 'h264', outputLocation: temporal, inputProps: t.inputProps});
    const segundos = composition.durationInFrames / composition.fps;
    console.log(`  duración real: ${segundos.toFixed(1)} s`);
    // el nombre lleva las plataformas que admiten su duración real: <nombre>_yt_tt_ig_fb.mp4
    const base = t.nombre.replace(/\.mp4$/, '');
    const final = `${base}_${plataformasPara(t.id === 'NarradoHorizontal' ? 'horizontal' : 'vertical', segundos)}.mp4`;
    normalizarAudio(temporal, path.join(salida, final));
    // la versión anterior se borra solo cuando la nueva ya está escrita
    for (const f of versionesDe(fs.readdirSync(salida), base)) if (f !== final) fs.rmSync(path.join(salida, f));
    console.log(`  → ${final}`);
    exitos++;
  } catch (e) {
    // no abortar todo el lote por un video
    console.error(`  [error] No se pudo generar ${t.nombre}: ${e instanceof Error ? e.message : e}`);
  } finally {
    fs.rmSync(temporal, {force: true});
  }
}

console.log(`\nListo: ${exitos}/${total} video(s) generados en ${salida}`);
process.exitCode = exitos === total ? 0 : 1;
