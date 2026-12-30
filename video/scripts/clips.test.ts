// Modo video ("animacion": "video"): duración y prompt de cada clip, la cola de fal (sin red, fetch simulado),
// la caché, el coste en planificar y los avisos de validar. Ejecutar: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {estilo} from '../src/estilo.ts';
import {duracionClip, esErrorDeCuenta, generarClip, promptClip, rutaClip} from './imagenes.ts';
import {planificar} from './plan.ts';
import {validarGuion} from './validar.ts';

// sin esperas reales en las pruebas
(estilo.clips as {sondeoMs: number}).sondeoMs = 0;
(estilo.imagenes.reintentosFal as {esperaMs: number}).esperaMs = 0;
const silencio = () => {};

test('duracionClip: el clip más corto que cubre el plano; más largo que 10 s, ralentizado', () => {
  assert.deepEqual(duracionClip(2), {duracion: 5, ritmo: 1});
  assert.deepEqual(duracionClip(5), {duracion: 5, ritmo: 1});
  assert.deepEqual(duracionClip(7), {duracion: 10, ritmo: 1});
  const largo = duracionClip(12);
  assert.equal(largo.duracion, 10);
  assert.ok(Math.abs(largo.ritmo - 10 / 12) < 1e-9);
});

test('promptClip: el movimiento del plano (o uno genérico) y el tono del canal', () => {
  assert.equal(promptClip('a man laughs and raises his glass.', 'lumi'), `a man laughs and raises his glass. ${estilo.canales.lumi.movimiento}`);
  assert.ok(promptClip(undefined).endsWith(estilo.canales.entrelineas.movimiento));
});

const imagenDePrueba = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-'));
  const imagen = path.join(dir, 'escena.jpg');
  fs.writeFileSync(imagen, 'JPEG');
  return {dir, imagen};
};

test('generarClip: envía a la cola de fal, sondea hasta COMPLETED, descarga y después sale de caché', async () => {
  const {dir, imagen} = imagenDePrueba();
  const urls: string[] = [];
  let cuerpo: any;
  let sondeos = 0;
  const fetchFalso = (async (url: string, init?: RequestInit) => {
    urls.push(url);
    if (url === `https://queue.fal.run/${estilo.clips.modelo}`) {
      cuerpo = JSON.parse(init!.body as string);
      return Response.json({request_id: 'r1', status_url: 'https://cola/estado', response_url: 'https://cola/resultado'});
    }
    if (url === 'https://cola/estado') return Response.json({status: ++sondeos < 2 ? 'IN_PROGRESS' : 'COMPLETED'});
    if (url === 'https://cola/resultado') return Response.json({video: {url: 'https://cdn/clip.mp4'}});
    return new Response('MP4');
  }) as typeof fetch;
  const destino = path.join(dir, '01_clip.mp4');
  assert.equal(await generarClip(imagen, 'a door opens', 5, destino, {fetch: fetchFalso, env: {FAL_KEY: 'k'}, log: silencio}), 'fal');
  assert.equal(cuerpo.start_image_url, `data:image/jpeg;base64,${Buffer.from('JPEG').toString('base64')}`);
  assert.equal(cuerpo.duration, '5'); // Kling lo pide como texto
  assert.equal(cuerpo.generate_audio, false);
  assert.equal(cuerpo.negative_prompt, estilo.clips.negativo);
  assert.equal(sondeos, 2);
  assert.equal(fs.readFileSync(destino, 'utf8'), 'MP4');
  assert.ok(!fs.existsSync(`${destino}.parcial`));
  const llamadas = urls.length;
  assert.equal(await generarClip(imagen, 'a door opens', 5, destino, {fetch: fetchFalso, env: {FAL_KEY: 'k'}, log: silencio}), 'cache');
  assert.equal(urls.length, llamadas);
});

test('generarClip: sin saldo (402) es un error de cuenta y no deja archivo', async () => {
  const {dir, imagen} = imagenDePrueba();
  let llamadas = 0;
  const sinSaldo = (async () => (llamadas++, new Response('Exhausted balance', {status: 402}))) as typeof fetch;
  const destino = path.join(dir, '01_clip.mp4');
  const error = await generarClip(imagen, 'x', 5, destino, {fetch: sinSaldo, env: {FAL_KEY: 'k'}, log: silencio}).catch((e) => e);
  assert.ok(esErrorDeCuenta(error));
  assert.equal(llamadas, 1); // los errores de cuenta no se reintentan
  assert.ok(!fs.existsSync(destino));
});

// --- planificar y validar en modo video ---
const dirPublic = fs.mkdtempSync(path.join(os.tmpdir(), 'misreels-clips-'));
fs.mkdirSync(path.join(dirPublic, 'musica'));
fs.writeFileSync(path.join(dirPublic, 'musica', 'a.mp3'), '');
fs.mkdirSync(path.join(dirPublic, 'escenas', 'dadas'), {recursive: true});
fs.writeFileSync(path.join(dirPublic, 'escenas', 'dadas', 'una.jpg'), 'JPEG');
const historia = (texto: string, extra: Record<string, unknown> = {}) => ({
  formato: 'historia',
  idioma: 'es',
  id: 'prueba-clips',
  musica: 'musica',
  animacion: 'video',
  escenas: [{texto, imagen: 'escenas/dadas/una.jpg', movimiento: 'the camera slowly pushes in', ...extra}],
});
const texto = 'Aquella tarde de invierno, la abuela abrió la vieja caja de cartas y empezó a leerlas despacio, una por una.';

test('planificar: un clip por imagen con su coste mínimo; uno ya generado cuenta como caché', () => {
  const g = validarGuion(historia(texto), {dirPublic, env: {FAL_KEY: 'x'}}).guion!;
  assert.deepEqual(planificar(dirPublic, g).clips, {total: 1, enCache: 0, costeMinimo: estilo.clips.duraciones[0] * estilo.clips.costoPorSegundo});
  // el render puede haberlo pedido de 10 s: sigue siendo caché
  const ruta = rutaClip(dirPublic, 'prueba-clips', {escena: 0, plano: 0, relativa: 'escenas/dadas/una.jpg'}, promptClip('the camera slowly pushes in'), 10);
  fs.mkdirSync(path.dirname(path.join(dirPublic, ruta)), {recursive: true});
  fs.writeFileSync(path.join(dirPublic, ruta), 'MP4');
  assert.deepEqual(planificar(dirPublic, g).clips, {total: 1, enCache: 1, costeMinimo: 0});
  // sin modo video no hay clips
  const zoom = validarGuion({...historia(texto), animacion: 'zoom'}, {dirPublic, env: {FAL_KEY: 'x'}}).guion!;
  assert.equal(planificar(dirPublic, zoom).clips, undefined);
});

test('validar: en modo video avisa de planos que pagarían de más y exige FAL_KEY', () => {
  const corto = validarGuion(historia(texto, {planos: [{desde: 'empezó a leerlas', imagen: 'escenas/dadas/una.jpg'}]}), {dirPublic, env: {FAL_KEY: 'x'}});
  // «empezó a leerlas despacio, una por una»: 7 de las 20 palabras de una escena de ~8,5 s → ~3 s, paga un clip de 5 s
  assert.ok(corto.problemas.some((p) => p.nivel === 'aviso' && p.campo === 'escenas.0.planos.0.desde' && p.mensaje.includes('modo video')));
  const sinKey = validarGuion(historia(texto), {dirPublic, env: {}});
  assert.ok(sinKey.problemas.some((p) => p.nivel === 'error' && p.campo === 'animacion'));
});
