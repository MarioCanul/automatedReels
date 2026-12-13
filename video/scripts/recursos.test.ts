import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {AUDIO, estimarSegundos, listarMedios, rotar} from './recursos.ts';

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

test('rotar es determinista y conserva todos los elementos', () => {
  const lista = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(rotar(lista, 'caballero'), rotar(lista, 'caballero'));
  assert.deepEqual([...rotar(lista, 'x')].sort(), lista);
  const inicios = new Set(['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis'].map((k) => rotar(lista, k)[0]));
  assert.ok(inicios.size > 1, 'claves distintas deben empezar en pistas distintas');
});

test('estimarSegundos cuadra con un video real (215 palabras, 12 escenas ≈ 92 s)', () => {
  const textos = Array.from({length: 12}, (_, i) => Array(i < 11 ? 18 : 17).fill('palabra').join(' '));
  const s = estimarSegundos(textos, 'es');
  assert.ok(s > 88 && s < 95, `estimado ${s}`);
});
