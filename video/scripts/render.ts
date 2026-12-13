// Renderiza un guion JSON (validado con zod) a MP4 en salida/.
// Uso: npm run render -- <ruta/al/guion.json>
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {estilo} from '../src/estilo.ts';
import {esquemaGuion, type GuionHistoria, type GuionReels} from '../src/esquema.ts';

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
type Trabajo = {id: 'Reel' | 'Historia'; inputProps: Record<string, unknown>; nombre: string; descripcion: string};

const trabajosReels = (g: GuionReels): Trabajo[] =>
  g.items.map((item, i) => ({
    id: 'Reel',
    nombre: `${g.prefijo}_${String(i + 1).padStart(2, '0')}.mp4`,
    descripcion: `"${item.texto}"`,
    inputProps: {texto: item.texto, fondo: g.fondo, musica: g.musica, duracionMax: g.duracionMax},
  }));

/** Genera voz + subtítulos de cada escena (edge-tts) y devuelve el trabajo de render. */
const trabajoHistoria = (g: GuionHistoria): Trabajo => {
  const carpeta = `generado/${g.id}_${g.idioma}`;
  const escenas = g.escenas.map((e, i) => {
    const n = String(i + 1).padStart(2, '0');
    const faltante = path.join(dirPublic, e.imagen);
    if (!fs.existsSync(faltante)) throw new Error(`No existe la imagen de la escena ${i + 1}: ${faltante}`);
    return {texto: e.texto, imagen: e.imagen, audio: `${carpeta}/${n}.mp3`, subtitulos: `${carpeta}/${n}.json`};
  });

  console.log(`Generando voz (${estilo.voz[g.idioma]}) para ${escenas.length} escena(s)...`);
  const tareas = {
    voz: estilo.voz[g.idioma],
    velocidad: estilo.voz.velocidad,
    escenas: escenas.map((e) => ({
      texto: e.texto,
      mp3: path.join(dirPublic, e.audio),
      json: path.join(dirPublic, e.subtitulos),
    })),
  };
  const r = spawnSync(python, [path.join(dirVideo, 'scripts', 'voz.py')], {
    input: JSON.stringify(tareas),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (r.status !== 0) throw new Error(`Falló la generación de voz (código ${r.status ?? r.error?.message})`);

  return {
    id: 'Historia',
    nombre: `${g.id}_${g.idioma}.mp4`,
    descripcion: `${escenas.length} escena(s)`,
    inputProps: {musica: g.musica, escenas: escenas.map(({texto, ...resto}) => resto)},
  };
};

let trabajos: Trabajo[];
try {
  trabajos = guion.formato === 'reel' ? trabajosReels(guion) : [trabajoHistoria(guion)];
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

for (const [i, t] of trabajos.entries()) {
  console.log(`[${i + 1}/${total}] generando ${t.nombre}: ${t.descripcion}`);
  try {
    const composition = await selectComposition({serveUrl, id: t.id, inputProps: t.inputProps});
    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      outputLocation: path.join(salida, t.nombre),
      inputProps: t.inputProps,
    });
    exitos++;
  } catch (e) {
    // no abortar todo el lote por un video
    console.error(`  [error] No se pudo generar ${t.nombre}: ${e instanceof Error ? e.message : e}`);
  }
}

console.log(`\nListo: ${exitos}/${total} video(s) generados en ${salida}`);
process.exitCode = exitos === total ? 0 : 1;
