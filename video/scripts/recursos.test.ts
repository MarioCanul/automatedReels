import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {AUDIO, estimarSegundos, huerfanas, listarMedios, listarOpcional, plataformasPara, rotar, versionesDe} from './recursos.ts';

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'misreels-recursos-'));
for (const f of ['musica/epica/b.mp3', 'musica/epica/a.mp3', 'musica/calma/c.wav', 'musica/notas.txt']) {
  fs.mkdirSync(path.dirname(path.join(base, f)), {recursive: true});
  fs.writeFileSync(path.join(base, f), '');
}
fs.mkdirSync(path.join(base, 'vacia'));

test('un archivo se devuelve tal cual', () => {
  assert.deepEqual(listarMedios(base, 'musica/epica/a.mp3', AUDIO), ['musica/epica/a.mp3']);
});

test('una carpeta devuelve sus audios, recursivo y ordenado', () => {
  assert.deepEqual(listarMedios(base, 'musica/epica', AUDIO), ['musica/epica/a.mp3', 'musica/epica/b.mp3']);
  assert.deepEqual(listarMedios(base, 'musica', AUDIO), ['musica/calma/c.wav', 'musica/epica/a.mp3', 'musica/epica/b.mp3']);
});

test('ruta inexistente o carpeta sin medios dan error', () => {
  assert.throws(() => listarMedios(base, 'no-existe', AUDIO), /No existe/);
  assert.throws(() => listarMedios(base, 'vacia', AUDIO), /no tiene archivos/);
});

test('listarOpcional: sin la ruta, lista vacía; con ella, igual que listarMedios', () => {
  assert.deepEqual(listarOpcional(base, 'sfx/escena', AUDIO), []);
  assert.deepEqual(rotar([], 'id'), []); // render rota la lista de sfx aunque esté vacía
  assert.deepEqual(listarOpcional(base, 'musica/epica', AUDIO), listarMedios(base, 'musica/epica', AUDIO));
});

test('rotar es determinista y conserva todos los elementos', () => {
  const lista = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(rotar(lista, 'caballero'), rotar(lista, 'caballero'));
  assert.deepEqual([...rotar(lista, 'x')].sort(), lista);
  const inicios = new Set(['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis'].map((k) => rotar(lista, k)[0]));
  assert.ok(inicios.size > 1, 'claves distintas deben empezar en pistas distintas');
});

/**
 * Textos narrados de un guion de calibración, en orden (en los resúmenes: intro, tarjeta de cada capítulo y sus escenas).
 * Los guiones viven en scripts/calibracion/: son copias fijas de videos de producción ya medidos, no se renderizan.
 */
const textosDe = (archivo: string): {textos: string[]; idioma: 'es' | 'en'} => {
  const g = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'calibracion', archivo), 'utf8'));
  if (g.formato === 'historia') return {textos: g.escenas.map((e: {texto: string}) => e.texto), idioma: g.idioma};
  const etiqueta = g.idioma === 'es' ? 'Capítulo' : 'Chapter';
  const textos = [g.libro.intro, ...g.capitulos.flatMap((c: {titulo: string; escenas: {texto: string}[]}, i: number) =>
    [`${etiqueta} ${i + 1}. ${c.titulo}`, ...c.escenas.map((e) => e.texto)])];
  return {textos, idioma: g.idioma};
};

test('estimarSegundos cuadra (±5 %) con la duración real de los videos de producción', () => {
  // duraciones reales medidas en los MP4 renderizados el 13/12/2026
  for (const [archivo, real] of [['apologia-socrates.json', 177.8], ['apologia-socrates-en.json', 171.6],
    ['duda-metodica.json', 72.4], ['duda-metodica-en.json', 72.2]] as const) {
    const {textos, idioma} = textosDe(archivo);
    const s = estimarSegundos(textos, idioma);
    assert.ok(Math.abs(s - real) / real < 0.05, `${archivo}: estimado ${s.toFixed(1)} s, real ${real} s`);
  }
});

test('huerfanas: solo imágenes generadas (NN_hash.jpg) que nadie usa; nunca las del usuario', () => {
  const archivos = ['01_aaaaaaaaaa.jpg', '02_bbbbbbbbbb.jpg', '02_cccccccccc.jpg', 'portada.jpg', 'notas.txt'];
  assert.deepEqual(huerfanas(archivos, new Set(['01_aaaaaaaaaa.jpg', '02_cccccccccc.jpg'])), ['02_bbbbbbbbbb.jpg']);
  assert.deepEqual(huerfanas(archivos, new Set()), ['01_aaaaaaaaaa.jpg', '02_bbbbbbbbbb.jpg', '02_cccccccccc.jpg']);
  // los mapas de profundidad del parallax también se limpian
  assert.deepEqual(huerfanas(['prof_aaaaaaaaaa.png', 'prof_bbbbbbbbbb.png', 'prof.png'], new Set(['prof_aaaaaaaaaa.png'])), ['prof_bbbbbbbbbb.png']);
});

test('plataformasPara: sufijo según orientación y duración, en el orden de estilo.plataformas', () => {
  assert.equal(plataformasPara('vertical', 8), 'yt_tt_ig_fb');
  assert.equal(plataformasPara('vertical', 180), 'yt_tt_ig_fb');
  assert.equal(plataformasPara('vertical', 240), 'yt_tt');
  assert.equal(plataformasPara('vertical', 301), 'yt');
  assert.equal(plataformasPara('horizontal', 146), 'yt_fb');
  assert.equal(plataformasPara('horizontal', 600), 'yt');
});

test('versionesDe: solo el mismo video, con o sin sufijo de plataformas', () => {
  const archivos = ['ivan_01.mp4', 'ivan_01_yt_tt.mp4', 'ivan_01_yt_tt_ig_fb.mp4', 'ivan_012.mp4', 'ivan_01_vertical.mp4', 'otro_ivan_01.mp4', 'ivan_01_yt.jpg'];
  assert.deepEqual(versionesDe(archivos, 'ivan_01'), ['ivan_01.mp4', 'ivan_01_yt_tt.mp4', 'ivan_01_yt_tt_ig_fb.mp4']);
});
