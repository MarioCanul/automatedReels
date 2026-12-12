// Renderiza un guion JSON (validado con zod) a MP4 en salida/.
// Uso: npm run render -- <ruta/al/guion.json>
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {esquemaGuionReels} from '../src/esquema.ts';

const dirVideo = path.resolve(import.meta.dirname, '..');
const salida = path.resolve(dirVideo, '..', 'salida');

const arg = process.argv[2];
if (!arg) {
  console.error('Uso: npm run render -- <guion.json>');
  process.exit(1);
}
// npm cambia el cwd a video/: resolver contra la carpeta desde donde se llamó.
const rutaGuion = path.resolve(process.env.INIT_CWD ?? process.cwd(), arg);

const leido = esquemaGuionReels.safeParse(JSON.parse(fs.readFileSync(rutaGuion, 'utf8')));
if (!leido.success) {
  console.error(`Guion inválido (${rutaGuion}):\n${z.prettifyError(leido.error)}`);
  process.exit(1);
}
const guion = leido.data;

console.log('Preparando bundle de Remotion...');
const serveUrl = await bundle({
  entryPoint: path.join(dirVideo, 'src', 'index.ts'),
  rootDir: dirVideo,
});
fs.mkdirSync(salida, {recursive: true});

const total = guion.items.length;
let exitos = 0;
console.log(`Se generarán ${total} reel(s) desde ${rutaGuion}.\n`);

for (const [i, item] of guion.items.entries()) {
  const nombre = `${guion.prefijo}_${String(i + 1).padStart(2, '0')}.mp4`;
  console.log(`[${i + 1}/${total}] generando ${nombre}: "${item.texto}"`);
  try {
    const inputProps = {texto: item.texto, fondo: guion.fondo, musica: guion.musica, duracionMax: guion.duracionMax};
    const composition = await selectComposition({serveUrl, id: 'Reel', inputProps});
    await renderMedia({composition, serveUrl, codec: 'h264', outputLocation: path.join(salida, nombre), inputProps});
    exitos++;
  } catch (e) {
    // no abortar todo el lote por un video
    console.error(`  [error] No se pudo generar ${nombre}: ${e instanceof Error ? e.message : e}`);
  }
}

console.log(`\nListo: ${exitos}/${total} reel(s) generados en ${salida}`);
process.exitCode = exitos === total ? 0 : 1;
