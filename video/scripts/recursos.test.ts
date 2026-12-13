import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {AUDIO, estimarSegundos, listarMedios, listarOpcional, rotar} from './recursos.ts';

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

const textos = (escenas: number, palabras: number) =>
  Array.from({length: escenas}, (_, i) => Array(Math.floor(palabras / escenas) + (i < palabras % escenas ? 1 : 0)).fill('p').join(' '));

test('estimarSegundos cuadra con videos reales, largos y cortos', () => {
  for (const [escenas, palabras, real] of [[12, 215, 92.5], [5, 46, 25.4], [3, 45, 18.8]]) {
    const s = estimarSegundos(textos(escenas, palabras));
    assert.ok(Math.abs(s - real) / real < 0.1, `${escenas} escenas, ${palabras} palabras: estimado ${s}, real ${real}`);
  }
});
