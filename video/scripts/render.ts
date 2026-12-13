// Renderiza un guion JSON (validado con zod) a MP4 en salida/.
// Uso: npm run render -- <ruta/al/guion.json>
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
import {expandirPersonajes, generarImagen, promptCompleto} from './imagenes.ts';

const dirVideo = path.resolve(import.meta.dirname, '..');
const dirPublic = path.join(dirVideo, 'public');
const salida = path.resolve(dirVideo, '..', 'salida');
const python = path.resolve(dirVideo, '..', 'venv', 'Scripts', 'python.exe');

const arg = process.argv[2];
if (!arg) {
  console.error('Uso: npm run render -- <guion.json>');
  process.exit(1);
}
// npm cambia el cwd a video/: resolver contra la carpeta desde donde se llamó.
const rutaGuion = path.resolve(process.env.INIT_CWD ?? process.cwd(), arg);

const leido = esquemaGuion.safeParse(JSON.parse(fs.readFileSync(rutaGuion, 'utf8')));
if (!leido.success) {
  console.error(`Guion inválido (${rutaGuion}):\n${z.prettifyError(leido.error)}`);
  process.exit(1);
}
const guion = leido.data;

/** Un video a renderizar: composición + props + archivo de salida. */
type Trabajo = {id: 'Reel' | 'Narrado' | 'NarradoHorizontal'; inputProps: Record<string, unknown>; nombre: string; descripcion: string};
type Orientacion = 'vertical' | 'horizontal';

const trabajosReels = (g: GuionReels): Trabajo[] =>
  g.items.map((item, i) => ({
    id: 'Reel',
    nombre: `${g.prefijo}_${String(i + 1).padStart(2, '0')}.mp4`,
    descripcion: `"${item.texto}"`,
    inputProps: {texto: item.texto, fondo: g.fondo, musica: g.musica, duracionMax: g.duracionMax},
  }));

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

/**
 * Resuelve la imagen de cada escena para una orientación: usa la dada o la genera desde el prompt.
 * Las generadas se guardan por id (compartidas entre idiomas) con un hash del prompt final:
 * si cambia el prompt, el personaje o el estilo, se regenera; si no, se reutiliza sin pagar.
 */
const resolverImagenes = async (
  g: GuionHistoria | GuionResumen,
  escenas: EscenaPlana[],
  orientacion: Orientacion,
): Promise<(string | undefined)[]> => {
  const tamano = estilo.imagenes[orientacion];
  const resultado: (string | undefined)[] = [];
  for (const [i, e] of escenas.entries()) {
    if (e.imagen) {
      if (!fs.existsSync(path.join(dirPublic, e.imagen))) {
        throw new Error(`No existe la imagen de la escena ${i + 1}: ${path.join(dirPublic, e.imagen)}`);
      }
      resultado.push(e.imagen);
    } else if (e.prompt) {
      const prompt = expandirPersonajes(e.prompt, g.personajes);
      const hash = createHash('sha1').update(`${promptCompleto(prompt)}|${tamano.ancho}x${tamano.alto}`).digest('hex').slice(0, 10);
      const relativa = `escenas/${g.id}/${String(i + 1).padStart(2, '0')}_${hash}.jpg`;
      const usado = await generarImagen(prompt, tamano, path.join(dirPublic, relativa));
      console.log(`  imagen ${i + 1} (${orientacion}): ${usado === 'cache' ? 'reutilizada' : `generada con ${usado}`}`);
      resultado.push(relativa);
    } else {
      resultado.push(undefined); // tarjeta de capítulo o portada sin imagen
    }
  }
  return resultado;
};

const trabajosNarrados = async (g: GuionHistoria | GuionResumen): Promise<Trabajo[]> => {
  const escenas = g.formato === 'historia' ? escenasHistoria(g) : escenasResumen(g);
  const orientaciones: Orientacion[] = g.formato === 'resumen' ? g.orientaciones : ['vertical'];
  // imágenes primero: si falla un proveedor no se gasta tiempo en la voz
  const imagenes = new Map<Orientacion, (string | undefined)[]>();
  for (const o of orientaciones) imagenes.set(o, await resolverImagenes(g, escenas, o));
  const audios = generarVoz(g, escenas);

  return orientaciones.map((o) => ({
    id: o === 'horizontal' ? 'NarradoHorizontal' : 'Narrado',
    nombre: g.formato === 'resumen' ? `${g.id}_${g.idioma}_${o}.mp4` : `${g.id}_${g.idioma}.mp4`,
    descripcion: `${escenas.length} escena(s), ${o}`,
    inputProps: {
      musica: g.musica,
      escenas: escenas.map((e, i) => ({
        tipo: e.tipo,
        imagen: imagenes.get(o)![i],
        titulo: e.titulo,
        subtitulo: e.subtitulo,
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
    normalizarAudio(temporal, path.join(salida, t.nombre));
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
