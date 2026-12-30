// Planos dentro de una escena y máscara del parallax (sin red). Ejecutar: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {mascaraFrente, umbralOtsu} from '../src/componentes/mascara.ts';
import {cortesDe, duracionesPlanos, indicesDe, normalizar, palabrasDe} from '../src/planos.ts';
import {planificarImagenes} from './plan.ts';
import {huerfanas} from './recursos.ts';
import {validarGuion} from './validar.ts';

// subtítulos como los deja voz.py: una palabra por Caption, con su puntuación pegada
const subtitulos = (texto: string, msPorPalabra = 400) =>
  texto.split(' ').map((w, i) => ({text: (i ? ' ' : '') + w, startMs: i * msPorPalabra, endMs: (i + 1) * msPorPalabra, timestampMs: null, confidence: null}));

test('normalizar: sin mayúsculas, tildes ni signos', () => {
  assert.equal(normalizar('¿Tristeza,'), 'tristeza');
  assert.equal(normalizar('Abrió'), 'abrio');
  assert.deepEqual(palabrasDe('Abrió la puerta... y lloró.'), ['abrio', 'la', 'puerta', 'y', 'lloro']);
});

test('indicesDe: busca cada desde en orden, nunca en la primera palabra', () => {
  const p = palabrasDe('Abrió la puerta y sintió tristeza al ver la casa vacía');
  assert.deepEqual(indicesDe(p, ['sintió tristeza', 'la casa']), [4, 8]);
  assert.deepEqual(indicesDe(p, ['abrió']), [null]); // la primera palabra ya es del primer plano
  assert.deepEqual(indicesDe(p, ['la casa', 'sintió']), [8, null]); // fuera de orden
});

test('cortesDe: cada plano entra al decir su palabra, con el adelanto', () => {
  const s = subtitulos('Abrió la puerta y sintió tristeza al ver la casa vacía.');
  // palabra 4 a 1600 ms y palabra 8 a 3200 ms; 30 fps y 100 ms de adelanto
  assert.deepEqual(cortesDe(['sintió', 'la casa'], s, 30, 150, 100), [45, 93]);
  // uno que no aparece se reparte entre sus vecinos
  assert.deepEqual(cortesDe(['sintió', 'nada', 'casa'], s, 30, 150, 0), [48, 78, 108]);
  // siempre crecientes y dentro de la escena
  assert.deepEqual(cortesDe(['vacía.'], s, 30, 60, 0), [59]);
});

const valle = {radio: 8, frente: [0.15, 0.85] as const};

test('máscara: separa persona y fondo, y la dilatación ensancha a la persona', () => {
  // 10×10: fondo 30, un cuadrado cercano de 4×4 a 220 en el centro
  const gris = new Uint8Array(100).fill(30);
  for (let y = 3; y < 7; y++) for (let x = 3; x < 7; x++) gris[y * 10 + x] = 220;
  const u = umbralOtsu(gris);
  assert.ok(u >= 30 && u < 220);
  const sin = mascaraFrente(gris, 10, 10, 0, 0, valle);
  assert.equal(sin.filter((v) => v === 255).length, 16);
  const ancha = mascaraFrente(gris, 10, 10, 1, 0, valle);
  assert.equal(ancha.filter((v) => v === 255).length, 36);
  assert.equal(ancha[0], 0);
});

test('máscara: la cabeza más atrás que el cuerpo no se separa de él (caso de prueba-terror-15s, plano 2.2)', () => {
  // 10×10: fondo lejano 57, cabeza 96 (filas 2–3), cuerpo 179 (filas 4–8) y un marco de puerta a 237 (columna 9)
  const gris = new Uint8Array(100).fill(57);
  for (let y = 2; y < 4; y++) for (let x = 3; x < 7; x++) gris[y * 10 + x] = 96;
  for (let y = 4; y < 9; y++) for (let x = 2; x < 8; x++) gris[y * 10 + x] = 179;
  for (let y = 0; y < 10; y++) gris[y * 10 + 9] = 237;
  assert.ok(umbralOtsu(gris) >= 96); // Otsu (el método anterior) dejaba la cabeza en el fondo: el corte cruzaba el cuello
  const m = mascaraFrente(gris, 10, 10, 0, 0, valle);
  assert.equal(m[2 * 10 + 4], 255); // cabeza
  assert.equal(m[6 * 10 + 4], 255); // cuerpo
  assert.equal(m[0], 0); // fondo
});

const dirPublic = fs.mkdtempSync(path.join(os.tmpdir(), 'misreels-planos-'));
fs.mkdirSync(path.join(dirPublic, 'musica'));
fs.writeFileSync(path.join(dirPublic, 'musica', 'a.mp3'), '');
const historia = (planos: unknown[]) => ({
  formato: 'historia',
  idioma: 'es',
  id: 'prueba-planos',
  animacion: 'parallax',
  musica: 'musica',
  personajes: {Ana: 'a woman in a red coat'},
  lugares: {Casa: 'a small blue wooden house'},
  escenas: [{texto: 'Ana abrió la puerta de su casa y sintió una tristeza enorme al ver todo vacío.', prompt: '{Ana} opening the door of {Casa}, medium shot', planos}],
});

test('validar: planos con desde que no está, demasiado seguidos o con lugar sin definir', () => {
  const ok = validarGuion(historia([{desde: 'sintió una tristeza', prompt: 'close-up of {Ana} crying'}]), {dirPublic, env: {FAL_KEY: 'x'}});
  assert.deepEqual(ok.problemas.filter((p) => p.nivel !== 'info'), []);
  const mal = validarGuion(historia([{desde: 'lloró', prompt: '{Ana} at {Jardin}'}]), {dirPublic, env: {FAL_KEY: 'x'}});
  assert.ok(mal.problemas.some((p) => p.nivel === 'error' && p.campo === 'escenas.0.planos.0.desde'));
  assert.ok(mal.problemas.some((p) => p.nivel === 'error' && p.campo === 'escenas.0.planos.0.prompt' && p.mensaje.includes('Jardin')));
  const seguidos = validarGuion(historia([{desde: 'abrió', prompt: 'a door'}, {desde: 'la puerta', prompt: 'a key'}]), {dirPublic, env: {FAL_KEY: 'x'}});
  assert.ok(seguidos.problemas.some((p) => p.nivel === 'aviso' && p.campo === 'escenas.0.planos.1.desde'));
});

test('plan: una imagen por plano (NN_ y NN-P_), con lugares expandidos, y la limpieza las reconoce', () => {
  const g = validarGuion(historia([{desde: 'sintió', prompt: 'close-up of {Ana} crying in {Casa}'}]), {dirPublic, env: {FAL_KEY: 'x'}}).guion!;
  assert.ok(g.formato === 'historia');
  const planes = planificarImagenes(dirPublic, g, [{tipo: 'imagen', ...g.escenas[0]}], 'vertical');
  assert.equal(planes.length, 2);
  assert.match(planes[0].relativa!, /^escenas\/prueba-planos\/01_[0-9a-f]{10}\.jpg$/);
  assert.match(planes[1].relativa!, /^escenas\/prueba-planos\/01-2_[0-9a-f]{10}\.jpg$/);
  assert.equal(planes[1].desde, 'sintió');
  assert.ok(planes[1].generar!.prompt.includes('a small blue wooden house') && planes[1].generar!.prompt.includes('a woman in a red coat'));
  const nombres = planes.map((p) => path.basename(p.relativa!));
  assert.deepEqual(huerfanas([...nombres, '02-3_aaaaaaaaaa.jpg'], new Set(nombres)), ['02-3_aaaaaaaaaa.jpg']);
});

test('duracionesPlanos: mide cada plano con los tiempos reales y descuenta el fundido del primero', () => {
  // caso real de guiones/prueba-estres.json: «Cuando lo tomó» dura 0,7 s y el fundido se come 0,4
  const subs = [
    {text: 'Cuando', startMs: 100, endMs: 400, timestampMs: null, confidence: null},
    {text: ' lo', startMs: 400, endMs: 512, timestampMs: null, confidence: null},
    {text: ' tomó', startMs: 512, endMs: 788, timestampMs: null, confidence: null},
    {text: ' descubrió', startMs: 788, endMs: 1350, timestampMs: null, confidence: null},
    {text: ' que', startMs: 1350, endMs: 1488, timestampMs: null, confidence: null},
  ];
  assert.deepEqual(duracionesPlanos(['descubrió que'], subs, 1888, 120, 400), [268, 1220]);
  assert.deepEqual(duracionesPlanos([], subs, 1888, 120, 400), [1488]);
});
