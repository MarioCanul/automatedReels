// Renderiza un guion JSON (validado con zod) a MP4 en salida/<canal>/.
// Uso: npm run render -- <ruta/al/guion.json> [--estimar | --solo-imagenes | --limpiar | --revisar | --borrador]
// --estimar: valida, estima duración, imágenes por generar y coste, y sale sin gastar nada.
// --solo-imagenes: genera las imágenes y un mosaico por orientación en salida/revision/ para revisarlas, sin voz ni video.
// --limpiar: borra de la caché las imágenes generadas que ya no usa ningún guion con el mismo id.
// --revisar: revisa los MP4 ya renderizados de este guion (sin volver a renderizar) y deja su informe en salida/revision/.
// --borrador: render rápido a escala reducida en salida/borrador/, sin revisión, para ver ritmo, subtítulos y mezcla con sonido.
// --aceptar-coste: con "animacion": "video", permite generar clips que cuesten más que estilo.clips.maxUsd.
import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import type {Caption} from '@remotion/captions';
import {estilo} from '../src/estilo.ts';
import {sonidos} from '../src/animada/sonidos.ts';
import {duracionesPlanos} from '../src/planos.ts';
import {esquemaGuion, type Guion, type GuionReels} from '../src/esquema.ts';
import {consultarSaldoFal, duracionClip, esErrorDeCuenta, generarClip, generarImagen, generarProfundidad, prepararProveedores, promptClip, rutaClip, rutaProfundidad} from './imagenes.ts';
import {desdesDe, escenasDe, escenasReel, fuenteReel, nombreBase, orientacionesDe, planificar, planificarImagenes, type EscenaPlana, type GuionNarrado, type ImagenPlan, type Orientacion} from './plan.ts';
import {AUDIO, huerfanas, listarMedios, listarOpcional, plataformasPara, rotar, versionesDe} from './recursos.ts';
import {duracionDe, parsearLoudnorm, resumirInforme, revisarImagenes, revisarVideo, type Comprobacion, type Tramo} from './revision.ts';
import {validarGuion} from './validar.ts';

const dirVideo = path.resolve(import.meta.dirname, '..');
const dirPublic = path.join(dirVideo, 'public');
const python = path.resolve(dirVideo, '..', 'venv', 'Scripts', 'python.exe');

const arg = process.argv[2];
const soloEstimar = process.argv.includes('--estimar');
const soloImagenes = process.argv.includes('--solo-imagenes');
const limpiar = process.argv.includes('--limpiar');
const soloRevisar = process.argv.includes('--revisar');
const borrador = process.argv.includes('--borrador');
const aceptarCoste = process.argv.includes('--aceptar-coste');
if (!arg || arg.startsWith('--')) {
  console.error('Uso: npm run render -- <guion.json> [--estimar | --solo-imagenes | --limpiar | --revisar | --borrador] [--aceptar-coste]');
  process.exit(1);
}
// npm cambia el cwd a video/: resolver contra la carpeta desde donde se llamó.
const rutaGuion = path.resolve(process.env.INIT_CWD ?? process.cwd(), arg);

/** Guiones de la misma carpeta (para comparar con la versión en el otro idioma); los ilegibles se ignoran. */
const hermanosDe = (ruta: string): Guion[] =>
  fs
    .readdirSync(path.dirname(ruta))
    .filter((f) => f.endsWith('.json') && path.join(path.dirname(ruta), f) !== ruta)
    .flatMap((f) => {
      try {
        const r = esquemaGuion.safeParse(JSON.parse(fs.readFileSync(path.join(path.dirname(ruta), f), 'utf8')));
        return r.success ? [r.data] : [];
      } catch {
        return [];
      }
    });

const validado = validarGuion(JSON.parse(fs.readFileSync(rutaGuion, 'utf8')), {dirPublic, hermanos: hermanosDe(rutaGuion)});
for (const p of validado.problemas) {
  const marca = {error: '✗', aviso: '⚠', info: 'ℹ'}[p.nivel];
  console.log(`${marca} ${p.campo ? `${p.campo}: ` : ''}${p.mensaje}${p.sugerencia ? ` → ${p.sugerencia}` : ''}`);
}
if (!validado.guion || validado.problemas.some((p) => p.nivel === 'error')) {
  console.error(`Guion con errores (${rutaGuion}): corrígelos antes de renderizar.`);
  process.exit(1);
}
const guion = validado.guion;
// Todo lo que produce un canal va en su carpeta: salida/<canal>/ (videos, textos, revision/ y borrador/).
const salida = path.resolve(dirVideo, '..', 'salida', guion.canal);

/** Un video a renderizar: composición + props + archivo de salida. */
type Trabajo = {
  id: 'Reel' | 'Narrado' | 'NarradoHorizontal';
  inputProps: Record<string, unknown>;
  nombre: string;
  descripcion: string;
  orientacion: Orientacion;
  webgl?: boolean; // parallax y animada lo necesitan en el navegador del render
};

const trabajosReels = async (g: GuionReels): Promise<Trabajo[]> => {
  if (limpiar) {
    // shortcut: --limpiar solo conoce la caché de los narrados (por id); añadir los reels (por prefijo) si crece escenas/<prefijo>/
    console.log('--limpiar todavía no limpia la caché de los reels.');
    process.exit(0);
  }
  // De una carpeta, el item i toma la pista i de la lista rotada: un lote alterna pistas.
  const elegir = (ruta: string, i: number) => {
    const lista = rotar(listarMedios(dirPublic, ruta, AUDIO), g.prefijo);
    return lista[i % lista.length];
  };
  const planes = planificarImagenes(dirPublic, fuenteReel(g), escenasReel(g), 'vertical');
  const profundidades = (await resolverImagenes(g.prefijo, new Map([['vertical', planes]]), g.animacion, () => true)).get('vertical');
  // modo video: cada imagen dura la parte que le toca del reel (Reel.tsx reparte a partes iguales)
  const clips =
    g.animacion === 'video'
      ? (await resolverClips(g.prefijo, g.canal, new Map([['vertical', planes]]), (p) => g.duracion / g.items[p.escena].prompts.length)).get('vertical')
      : undefined;
  return g.items.map((item, i) => ({
    id: 'Reel',
    nombre: `${nombreBase(g, 'vertical', i)}.mp4`,
    descripcion: `"${item.texto}"`,
    orientacion: 'vertical',
    webgl: g.animacion === 'parallax',
    inputProps: {
      texto: item.texto,
      imagenes: planes.flatMap((p, k) => (p.escena === i ? [{imagen: p.relativa!, profundidad: profundidades?.[k], ...clips?.[k]}] : [])),
      musica: elegir(item.musica ?? g.musica, i),
      duracion: g.duracion,
      animacion: g.animacion,
      canal: g.canal,
    },
  }));
};

/** Genera voz + subtítulos (edge-tts) de todas las escenas; devuelve las rutas relativas a public/. */
const generarVoz = async (g: GuionNarrado, escenas: EscenaPlana[]) => {
  const carpeta = `generado/${g.id}_${g.idioma}`;
  const rutas = escenas.map((_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return {audio: `${carpeta}/${n}.mp3`, subtitulos: `${carpeta}/${n}.json`};
  });
  const voz = estilo.canales[g.canal].voz;
  console.log(`Generando voz (${voz[g.idioma]}) para ${escenas.length} escena(s)...`);
  const tareas = {
    voz: voz[g.idioma],
    velocidad: voz.velocidad,
    escenas: escenas.map((e, i) => ({
      texto: e.texto,
      mp3: path.join(dirPublic, rutas[i].audio),
      json: path.join(dirPublic, rutas[i].subtitulos),
    })),
  };
  const hijo = spawn(python, [path.join(dirVideo, 'scripts', 'voz.py')], {stdio: ['pipe', 'inherit', 'inherit']});
  hijo.stdin.end(JSON.stringify(tareas));
  const codigo = await new Promise<number | null>((ok, mal) => {
    hijo.on('error', mal);
    hijo.on('close', ok);
  });
  if (codigo !== 0) throw new Error(`Falló la generación de voz (código ${codigo})`);
  return rutas;
};

/**
 * Borra de escenas/<id>/ las imágenes generadas que no usa ningún guion de la misma carpeta con ese id
 * (es y en comparten imágenes). Si algún guion de la carpeta no se puede leer, no borra nada.
 */
const limpiarCache = (g: GuionNarrado) => {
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
      for (const p of planificarImagenes(dirPublic, otro, escenasDe(otro), o)) {
        if (p.generar) usadas.add(path.basename(p.relativa!));
        // el mapa de profundidad de cada imagen que sigue en uso, también la de una imagen dada
        if (otro.animacion === 'parallax' && p.relativa && fs.existsSync(path.join(dirPublic, p.relativa))) {
          usadas.add(path.basename(rutaProfundidad(dirPublic, otro.id, p.relativa)));
        }
      }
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
const crearMosaico = (id: string, o: Orientacion, planes: ImagenPlan[]) => {
  const conImagen = planes.filter((p) => p.relativa).map((p) => ({p, escena: p.plano ? `${p.escena + 1}.${p.plano + 1}` : `${p.escena + 1}`}));
  if (!conImagen.length) return;
  const [ancho, alto, columnas] = o === 'vertical' ? [300, 530, 8] : [480, 270, 4];
  const lista = path.join(os.tmpdir(), `misreels-mosaico-${process.pid}.txt`);
  fs.writeFileSync(lista, conImagen.map((x) => `file '${path.join(dirPublic, x.p.relativa!).replace(/\\/g, '/')}'\nduration 1\n`).join(''));
  const destino = path.join(salida, 'revision', `${id}_${o}.jpg`);
  fs.mkdirSync(path.dirname(destino), {recursive: true});
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lista, '-vf',
    `scale=${ancho}:${alto}:force_original_aspect_ratio=increase,crop=${ancho}:${alto},tile=${columnas}x${Math.ceil(conImagen.length / columnas)}`,
    '-frames:v', '1', destino], {stdio: ['ignore', 'inherit', 'inherit']});
  fs.rmSync(lista, {force: true});
  if (r.status !== 0) throw new Error(`ffmpeg no pudo crear el mosaico (${r.error?.message ?? `código ${r.status}`})`);
  console.log(`Mosaico ${o}: ${destino}\n  de izquierda a derecha y de arriba abajo: escenas ${conImagen.map((x) => x.escena).join(', ')}`);
};

// Lo que se comprobó de las imágenes de cada orientación: se suma al informe de su video.
const revisionImagenes = new Map<Orientacion, Comprobacion[]>();

/**
 * Imágenes de un video (narrado o lote de reels): las genera o reutiliza, las revisa y, con parallax, saca su mapa
 * de profundidad. Con --estimar o --solo-imagenes el proceso termina aquí. Devuelve, por orientación, el mapa de
 * cada imagen en el orden de `imagenes` (undefined sin mapa). `conCapas` dice qué imágenes llevan mapa.
 */
const resolverImagenes = async (id: string, imagenes: Map<Orientacion, ImagenPlan[]>, animacion: Guion['animacion'], conCapas: (p: ImagenPlan) => boolean) => {
  const orientaciones = [...imagenes.keys()];
  // El saldo de fal se consulta una sola vez, con el número de imágenes que de verdad faltan.
  const porGenerar = orientaciones.flatMap((o) => imagenes.get(o)!.filter((p) => p.generar).map((p) => ({...p, o})));
  const nuevas = porGenerar.filter((p) => !fs.existsSync(path.join(dirPublic, p.relativa!))).length;
  if (soloEstimar) {
    console.log(`Imágenes por generar: ${nuevas} de ${porGenerar.length} (~${(nuevas * estilo.imagenes.costoFalPorImagen).toFixed(3)} USD en fal)`);
    if (animacion === 'parallax') {
      // las que ya tienen mapa no se pagan; sin la imagen generada aún no se puede saber, así que se cuentan todas
      const conImagen = orientaciones.flatMap((o) => imagenes.get(o)!.filter((p) => p.relativa));
      const {costoPorMapa} = estilo.narrado.parallax.profundidad;
      console.log(`Parallax: hasta ${conImagen.length} mapa(s) de profundidad (~${(conImagen.length * costoPorMapa).toFixed(3)} USD en fal; sin FAL_KEY la cámara se mueve sin capas)`);
    }
    process.exit(0);
  }
  const estado = await prepararProveedores(nuevas);
  for (const p of porGenerar) {
    const usado = await generarImagen(p.generar!.prompt, p.generar!.tamano, path.join(dirPublic, p.relativa!), {estado, canal: p.generar!.canal});
    console.log(`  imagen ${p.generar!.etiqueta} (${p.o}): ${usado === 'cache' ? 'reutilizada' : `generada con ${usado}`}`);
  }
  // antes de pagar voz y render: imágenes negras, vacías o repetidas
  for (const o of orientaciones) {
    const comprobadas = imagenes.get(o)!.flatMap((p) => (p.relativa ? [{escena: p.escena + 1, etiqueta: p.plano ? `${p.escena + 1}.${p.plano + 1}` : undefined,ruta: path.join(dirPublic, p.relativa)}] : []));
    const res = revisarImagenes(comprobadas);
    revisionImagenes.set(o, res);
    for (const c of res.filter((c) => c.estado !== 'ok')) console.log(`  ⚠ ${c.titulo} (${o}): ${c.detalle}`);
  }
  if (soloImagenes) {
    for (const o of orientaciones) crearMosaico(id, o, imagenes.get(o)!);
    process.exit(0);
  }
  // Parallax: un mapa de profundidad por imagen; si falta, la cámara se mueve sin capas.
  const profundidades = new Map<Orientacion, (string | undefined)[]>();
  if (animacion === 'parallax') {
    for (const o of orientaciones) {
      const lista: (string | undefined)[] = [];
      for (const p of imagenes.get(o)!) {
        if (!p.relativa || !conCapas(p)) {
          lista.push(undefined);
          continue;
        }
        const ruta = rutaProfundidad(dirPublic, id, p.relativa);
        const usado = await generarProfundidad(path.join(dirPublic, p.relativa), path.join(dirPublic, ruta), {estado});
        lista.push(usado ? ruta : undefined);
        console.log(`  profundidad ${p.plano ? `${p.escena + 1}.${p.plano + 1}` : p.escena + 1} (${o}): ${usado === 'cache' ? 'reutilizada' : usado ? `generada con ${usado}` : 'sin mapa (cámara sin capas)'}`);
      }
      profundidades.set(o, lista);
    }
  }
  return profundidades;
};

type Clip = {video: string; ritmo?: number};

/**
 * Modo video: anima cada imagen con estilo.clips según lo que dura su plano (`segundosDe`; null = sin clip, p. ej.
 * una tarjeta). Antes de gastar, para si los clips nuevos superan estilo.clips.maxUsd sin --aceptar-coste o si el
 * saldo de fal no llega. Si la cuenta falla (401/402/403), para todo: lo generado queda en caché. Otro fallo deja
 * ese plano como imagen con zoom. Devuelve, por orientación, el clip de cada imagen en el orden de `imagenes`.
 */
const resolverClips = async (id: string, canal: Guion['canal'], imagenes: Map<Orientacion, ImagenPlan[]>, segundosDe: (p: ImagenPlan) => number | null) => {
  const {concurrencia, costoPorSegundo, maxUsd, minPlanoSegundos, ralentiMin} = estilo.clips;
  const etiqueta = (p: ImagenPlan) => (p.plano ? `${p.escena + 1}.${p.plano + 1}` : `${p.escena + 1}`);
  const tareas = [...imagenes].flatMap(([o, planes]) =>
    planes.flatMap((p, k) => {
      const segundos = p.relativa ? segundosDe(p) : null;
      if (segundos === null) return [];
      const {duracion, ritmo} = duracionClip(segundos);
      const prompt = promptClip(p.movimiento, canal);
      return [{o, k, p, segundos, duracion, ritmo, prompt, ruta: rutaClip(dirPublic, id, {...p, relativa: p.relativa!}, prompt, duracion)}];
    }),
  );
  for (const t of tareas) {
    // solo los que se van a pagar: uno en caché ya no cuesta nada
    if (t.segundos < minPlanoSegundos && !fs.existsSync(path.join(dirPublic, t.ruta))) {
      console.log(`  ⚠ plano ${etiqueta(t.p)} (${t.o}) dura ${t.segundos.toFixed(1)} s: se paga un clip de ${t.duracion} s. Únelo con el siguiente o alarga su texto.`);
    }
    if (t.ritmo < ralentiMin) {
      console.log(`  ⚠ plano ${etiqueta(t.p)} (${t.o}) dura ${t.segundos.toFixed(1)} s: su clip va al ${Math.round(t.ritmo * 100)} % de velocidad. Pártelo con un plano.`);
    }
  }
  const nuevas = tareas.filter((t) => !fs.existsSync(path.join(dirPublic, t.ruta)));
  const coste = nuevas.reduce((s, t) => s + t.duracion, 0) * costoPorSegundo;
  console.log(`Clips de video: ${nuevas.length} por generar de ${tareas.length} (~${coste.toFixed(2)} USD en fal)`);
  if (nuevas.length) {
    if (coste > maxUsd && !aceptarCoste) {
      throw new Error(`Los clips nuevos cuestan ~${coste.toFixed(2)} USD, más que estilo.clips.maxUsd (${maxUsd} USD). Si es lo esperado, vuelve a lanzarlo con --aceptar-coste.`);
    }
    const saldo = await consultarSaldoFal(fetch, process.env, console.log);
    if (saldo === null) console.log('  saldo fal desconocido → se intentará igualmente');
    else if (saldo < coste + estilo.imagenes.reservaFal) {
      throw new Error(`Saldo de fal insuficiente para los clips: $${saldo.toFixed(2)}, hacen falta $${(coste + estilo.imagenes.reservaFal).toFixed(2)} con la reserva.`);
    }
  }
  const resultado = new Map([...imagenes].map(([o, planes]) => [o, planes.map((): Clip | undefined => undefined)] as const));
  let errorCuenta: unknown = null;
  const cola = [...tareas];
  // `concurrencia` trabajadores que van sacando clips de la cola: Kling tarda minutos por clip
  await Promise.all(
    Array.from({length: Math.min(concurrencia, cola.length)}, async () => {
      for (let t = cola.shift(); t && !errorCuenta; t = cola.shift()) {
        try {
          const usado = await generarClip(path.join(dirPublic, t.p.relativa!), t.prompt, t.duracion, path.join(dirPublic, t.ruta));
          resultado.get(t.o)![t.k] = {video: t.ruta, ritmo: t.ritmo < 1 ? t.ritmo : undefined};
          console.log(`  clip ${etiqueta(t.p)} (${t.o}): ${usado === 'cache' ? 'reutilizado' : `generado (${t.duracion} s)`}`);
        } catch (e) {
          if (esErrorDeCuenta(e)) {
            errorCuenta = e;
            return;
          }
          console.log(`  ⚠ clip ${etiqueta(t.p)} (${t.o}) falló (${(e instanceof Error ? e.message : String(e)).slice(0, 120)}): ese plano queda como imagen con zoom`);
        }
      }
    }),
  );
  if (errorCuenta) {
    throw new Error(`fal rechazó la cuenta (${errorCuenta instanceof Error ? errorCuenta.message.slice(0, 120) : errorCuenta}). Los clips ya generados quedan en caché: revisa el saldo y vuelve a lanzar el render.`);
  }
  return resultado;
};

const trabajosNarrados = async (g: GuionNarrado): Promise<Trabajo[]> => {
  const escenas = escenasDe(g);
  const orientaciones = orientacionesDe(g);
  if (limpiar) {
    limpiarCache(g);
    process.exit(0);
  }
  const musica = rotar(listarMedios(dirPublic, g.musica, AUDIO), g.id);
  const imagenes = new Map(orientaciones.map((o) => [o, planificarImagenes(dirPublic, g, escenas, o)] as const));
  // imágenes primero: si falla un proveedor no se gasta tiempo en la voz
  const profundidades = await resolverImagenes(g.id, imagenes, g.animacion, (p) => escenas[p.escena].tipo === 'imagen');
  const audios = await generarVoz(g, escenas);
  // Con los tiempos reales de la voz: ms que dura cada plano de cada escena de imagen (con su fundido de entrada).
  const {fps} = estilo.video;
  const entradaMs = (estilo.narrado.fundidoFrames / fps) * 1000;
  const duraciones = escenas.map((e, i) => {
    if (e.tipo !== 'imagen') return [];
    const subtitulos: Caption[] = JSON.parse(fs.readFileSync(path.join(dirPublic, audios[i].subtitulos), 'utf8'));
    // como Root.tsx: el MP3 (con su silencio final) más la pausa; sin ffprobe, el fin de la última palabra
    const vozMs = (duracionDe(path.join(dirPublic, audios[i].audio)) ?? 0) * 1000 || subtitulos[subtitulos.length - 1].endMs;
    return duracionesPlanos(desdesDe(e), subtitulos, vozMs + estilo.narrado.pausaMs, estilo.narrado.planos.adelantoMs, 0);
  });
  // planos que se ven tan poco que el corte parece un parpadeo (el primero, sin contar su fundido desde negro)
  duraciones.forEach((lista, i) => {
    if (lista.length < 2) return;
    lista.forEach((ms, k) => {
      const visto = ms - (k === 0 ? entradaMs : 0);
      if (visto < estilo.revision.planoMinSegundos * 1000) {
        console.log(`  ⚠ plano ${i + 1}.${k + 1} solo se ve ${(visto / 1000).toFixed(1)} s (mín. ${estilo.revision.planoMinSegundos} s): aleja su corte (\`desde\`) o alarga ese tramo del texto.`);
      }
    });
  });
  const clips =
    g.animacion === 'video'
      ? await resolverClips(g.id, g.canal, imagenes, (p) => (escenas[p.escena].tipo === 'imagen' ? (duraciones[p.escena][p.plano] ?? 0) / 1000 : null))
      : undefined;

  // Efecto en cada transición (no en la primera escena); sin la carpeta sfx/ no suena nada. El modo animada va a corte
  // seco y suena lo que pasa en la escena.
  const {sfx} = estilo.narrado;
  const efectos = {
    imagen: rotar(listarOpcional(dirPublic, sfx.escena, AUDIO), g.id),
    capitulo: rotar(listarOpcional(dirPublic, sfx.capitulo, AUDIO), g.id),
  };
  const efectoDe = (e: EscenaPlana, i: number) => {
    const lista = e.tipo === 'portada' || i === 0 || g.animacion === 'animada' ? [] : efectos[e.tipo];
    return lista.length ? lista[i % lista.length] : undefined;
  };

  return orientaciones.map((o) => ({
    id: o === 'horizontal' ? 'NarradoHorizontal' : 'Narrado',
    nombre: `${nombreBase(g, o)}.mp4`,
    descripcion: `${escenas.length} escena(s), ${o}`,
    orientacion: o,
    webgl: g.animacion === 'parallax' || g.animacion === 'animada',
    inputProps: {
      musica,
      animacion: g.animacion,
      canal: g.canal,
      sonidos: g.animacion === 'animada' ? Object.fromEntries(sonidos.map((s) => [s, listarOpcional(dirPublic, `${estilo.narrado.animada.sonidos.carpeta}/${s}`, AUDIO)])) : undefined,
      escenas: escenas.map((e, i) => {
        // imágenes de la escena en orden: la primera es la de la escena; las demás, sus planos con su `desde`
        const propias = imagenes.get(o)!.flatMap((p, k) => (p.escena === i ? [{p, profundidad: profundidades.get(o)?.[k], clip: clips?.get(o)?.[k]}] : []));
        const [primera, ...extra] = propias;
        return {
          tipo: e.tipo,
          imagen: primera.p.relativa,
          tomas: e.tomas,
          profundidad: primera.profundidad,
          ...primera.clip,
          planos: extra.length ? extra.map(({p, profundidad, clip}) => ({imagen: p.relativa!, profundidad, desde: p.desde!, ...clip})) : undefined,
          titulo: e.titulo,
          subtitulo: e.subtitulo,
          sfx: efectoDe(e, i),
          ambiente: e.ambiente,
          ...audios[i],
        };
      }),
    },
  }));
};

/**
 * Dónde caen la portada y las tarjetas de capítulo: quietas y casi negras a propósito, la revisión no las cuenta.
 * Misma cuenta que calcularNarrado (Root.tsx): cada escena dura su voz más la pausa. Sin voz generada, ninguna.
 */
const tramosEstaticos = (g: Guion): Tramo[] => {
  if (g.formato === 'reel') return [];
  const {fps} = estilo.video;
  let t = 0;
  const res: Tramo[] = [];
  for (const [i, e] of escenasDe(g).entries()) {
    const voz = duracionDe(path.join(dirPublic, 'generado', `${g.id}_${g.idioma}`, `${String(i + 1).padStart(2, '0')}.mp3`));
    if (voz === null) return [];
    const duracion = Math.ceil((voz + estilo.narrado.pausaMs / 1000) * fps) / fps;
    if (e.tipo !== 'imagen') res.push({inicio: t, duracion});
    t += duracion;
  }
  return res;
};

/** Tamaño de cada orientación, el mismo que usan las composiciones de Root.tsx. */
const tamanoDe = (o: Orientacion) =>
  o === 'vertical' ? {ancho: estilo.video.ancho, alto: estilo.video.alto} : {ancho: estilo.video.alto, alto: estilo.video.ancho};

let plan;
try {
  plan = planificar(dirPublic, guion);
} catch (e) {
  console.error(`[error] ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
if (guion.formato !== 'reel') {
  console.log(`Duración estimada: ~${Math.round(plan.segundos)} s${guion.duracionObjetivo ? ` (objetivo ${guion.duracionObjetivo} s)` : ''}`);
  console.log(`Plataformas: ${Object.entries(plan.plataformas).map(([o, p]) => `${o} → ${p}`).join(', ')}`);
}
if (plan.clips) {
  const {total, enCache, costeMinimo} = plan.clips;
  console.log(`Clips de video: ${total - enCache} por generar de ${total} (~${costeMinimo.toFixed(2)} USD en fal como mínimo: cada plano de más de ${estilo.clips.duraciones[0]} s cuesta el doble)`);
}

if (soloRevisar) {
  // Revisa lo que ya hay en salida/ sin renderizar: útil para videos hechos antes de existir la revisión.
  const existentes = fs.existsSync(salida) ? fs.readdirSync(salida) : [];
  for (const v of plan.videos) {
    const archivo = versionesDe(existentes, v.nombre)[0];
    if (!archivo) {
      console.log(`  ${v.nombre}: no hay MP4 en salida/`);
      continue;
    }
    console.log(`Revisando ${archivo}...`);
    const informe = await revisarVideo(path.join(salida, archivo), v.nombre, salida, {...tamanoDe(v.orientacion), fps: estilo.video.fps, segundosEstimados: guion.formato === 'reel' ? undefined : plan.segundos, estaticos: tramosEstaticos(guion)});
    console.log(resumirInforme(informe));
  }
  process.exit(0);
}

let trabajos: Trabajo[];
try {
  trabajos = guion.formato === 'reel' ? await trabajosReels(guion) : await trabajosNarrados(guion);
} catch (e) {
  console.error(`[error] ${e instanceof Error ? e.message : e}`);
  process.exit(1);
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

/**
 * Lleva la mezcla al volumen de estilo.audio; el video se copia sin recodificar.
 * Dos pasadas: en una sola, loudnorm ajusta sobre la marcha y en clips cortos (reels) se queda ~2 LU arriba.
 */
const normalizarAudio = (entrada: string, destino: string) => {
  const {lufs, picoDb} = estilo.audio;
  const objetivo = `loudnorm=I=${lufs}:TP=${picoDb}:LRA=11`;
  const medida = spawnSync('ffmpeg', ['-hide_banner', '-i', entrada, '-af', `${objetivo}:print_format=json`, '-vn', '-f', 'null', '-'], {encoding: 'utf8'});
  const m = parsearLoudnorm(medida.stderr ?? '');
  // sin medidas (audio mudo o fallo al medir) queda la pasada única de antes
  const filtro = m ? `${objetivo}:measured_I=${m.i}:measured_TP=${m.tp}:measured_LRA=${m.lra}:measured_thresh=${m.thresh}:offset=${m.offset}:linear=true` : objetivo;
  const r = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-i', entrada, '-c:v', 'copy', '-af', filtro,
      '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', destino],
    {stdio: ['ignore', 'inherit', 'inherit']},
  );
  if (r.status !== 0) throw new Error(`ffmpeg no pudo normalizar el audio (${r.error?.message ?? `código ${r.status}`})`);
};

for (const [i, t] of trabajos.entries()) {
  console.log(`[${i + 1}/${total}] generando ${t.nombre}: ${t.descripcion}`);
  const temporal = path.join(os.tmpdir(), `misreels-${process.pid}-${t.nombre}`);
  // Avisos del navegador durante el render (texto que no cabe, subtítulos demasiado largos); sin repetir.
  const avisosNavegador = new Set<string>();
  try {
    // WebGL solo para el parallax y el modo animada, para no cambiar cómo se renderiza lo demás
    const chromiumOptions = t.webgl ? {gl: (process.env.REMOTION_GL ?? estilo.narrado.parallax.gl) as typeof estilo.narrado.parallax.gl} : {};
    const composition = await selectComposition({serveUrl, id: t.id, inputProps: t.inputProps, chromiumOptions});
    await renderMedia({
      composition,
      serveUrl,
      chromiumOptions,
      codec: 'h264',
      scale: borrador ? estilo.borrador.escala : 1,
      outputLocation: temporal,
      inputProps: t.inputProps,
      onBrowserLog: (log) => {
        if (log.text.includes('[aviso]')) avisosNavegador.add(log.text.replace(/^.*\[aviso\]\s*/, ''));
      },
    });
    const segundos = composition.durationInFrames / composition.fps;
    console.log(`  duración real: ${segundos.toFixed(1)} s`);
    // el nombre lleva las plataformas que admiten su duración real: <nombre>_yt_tt_ig_fb.mp4
    const base = t.nombre.replace(/\.mp4$/, '');
    if (borrador) {
      // sin sufijo de plataformas ni revisión: comprobaría una resolución que no es la final
      const dirBorrador = path.join(salida, 'borrador');
      fs.mkdirSync(dirBorrador, {recursive: true});
      normalizarAudio(temporal, path.join(dirBorrador, `${base}.mp4`));
      for (const a of avisosNavegador) console.log(`  ⚠ ${a}`);
      console.log(`  → borrador/${base}.mp4`);
      exitos++;
      continue; // el finally borra el temporal igual
    }
    const final = `${base}_${plataformasPara(t.orientacion, segundos)}.mp4`;
    normalizarAudio(temporal, path.join(salida, final));
    // la versión anterior se borra solo cuando la nueva ya está escrita
    for (const f of versionesDe(fs.readdirSync(salida), base)) if (f !== final) fs.rmSync(path.join(salida, f));
    console.log(`  → ${final}`);
    exitos++;

    const extra: Comprobacion[] = [
      ...(revisionImagenes.get(t.orientacion) ?? []),
      ...(avisosNavegador.size
        ? [...avisosNavegador].map((a) => ({id: 'texto', estado: 'aviso' as const, titulo: 'Texto que no cabe', detalle: a}))
        : [{id: 'texto', estado: 'ok' as const, titulo: 'Texto en pantalla', detalle: 'Todo el texto cabe en su caja.'}]),
    ];
    try {
      const informe = await revisarVideo(path.join(salida, final), base, salida, {
        ancho: composition.width,
        alto: composition.height,
        fps: composition.fps,
        // narrados: frente a la estimación del guion; reels: frente a la composición (detecta un MP4 cortado)
        segundosEstimados: guion.formato === 'reel' ? segundos : plan.segundos,
        estaticos: tramosEstaticos(guion),
      }, extra);
      console.log(resumirInforme(informe));
    } catch (e) {
      // el video ya está bien escrito: un fallo de la revisión no lo invalida
      console.error(`  [aviso] No se pudo revisar ${final}: ${e instanceof Error ? e.message : e}`);
    }
  } catch (e) {
    // no abortar todo el lote por un video
    console.error(`  [error] No se pudo generar ${t.nombre}: ${e instanceof Error ? e.message : e}`);
  } finally {
    fs.rmSync(temporal, {force: true});
  }
}

// Remotion deja cada bundle (copia de public/, ~135 MB) en la carpeta temporal y nunca lo borra.
// Solo se borra si de verdad está dentro de ella: serveUrl también podría ser una URL.
if (path.resolve(serveUrl).startsWith(path.resolve(os.tmpdir()) + path.sep)) fs.rmSync(serveUrl, {recursive: true, force: true});

console.log(`\nListo: ${exitos}/${total} video(s) generados en ${salida}`);
process.exitCode = exitos === total ? 0 : 1;
