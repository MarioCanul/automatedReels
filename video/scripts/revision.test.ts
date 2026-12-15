import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {distancia, estadisticasGris, fueraDe, huella, momentoDe, parsearCongelados, parsearEbur128, parsearLoudnorm, parsearNegros, parsearSilencios, peorEstado, revisarImagenes} from './revision.ts';

// Salida real de ffmpeg 8.1 (video de prueba: 1 s negro, 3 s de tono y 3 s de silencio).
const stderr = `[Parsed_blackdetect_0 @ 000002066884fb80] black_start:0 black_end:1 black_duration:1
[Parsed_freezedetect_1 @ 0000020668851400] lavfi.freezedetect.freeze_start: 0
[Parsed_freezedetect_1 @ 0000020668851400] lavfi.freezedetect.freeze_duration: 1
[Parsed_freezedetect_1 @ 0000020668851400] lavfi.freezedetect.freeze_end: 1
[Parsed_freezedetect_1 @ 0000020668851400] lavfi.freezedetect.freeze_start: 4.5
[Parsed_silencedetect_2 @ 000002066884fdc0] silence_start: 3
[Parsed_ebur128_3 @ 0000020668851500] Summary:

  Integrated loudness:
    I:         -22.0 LUFS
    Threshold: -32.1 LUFS

  True peak:
    Peak:      -20.0 dBFS
[Parsed_silencedetect_2 @ 000002066884fdc0] silence_end: 6.016 | silence_duration: 3.016
`;

test('ebur128: volumen integrado y pico del resumen', () => {
  assert.deepEqual(parsearEbur128(stderr), {lufs: -22, pico: -20});
  assert.deepEqual(parsearEbur128('nada'), {lufs: null, pico: null});
});

test('tramos negros, silencios e imagen congelada (el último dura hasta el final)', () => {
  assert.deepEqual(parsearNegros(stderr), [{inicio: 0, duracion: 1}]);
  assert.deepEqual(parsearSilencios(stderr, 6.016), [{inicio: 3, duracion: 3.016}]);
  assert.deepEqual(parsearCongelados(stderr, 7), [{inicio: 0, duracion: 1}, {inicio: 4.5, duracion: 2.5}]);
});

test('estadísticas de gris: media y rango sin extremos', () => {
  const negra = new Uint8Array(4096);
  assert.deepEqual(estadisticasGris(negra), {media: 0, rango: 0});
  const degradado = Uint8Array.from({length: 4096}, (_, i) => i % 256);
  const {media, rango} = estadisticasGris(degradado);
  assert.ok(media > 120 && media < 135);
  assert.ok(rango > 230);
});

test('huella: imágenes parecidas cerca, distintas lejos', () => {
  const izquierdaClara = Uint8Array.from({length: 4096}, (_, i) => (i % 64 < 32 ? 200 : 20));
  const casiIgual = Uint8Array.from(izquierdaClara, (v, i) => (i === 5 ? 190 : v));
  const arribaClara = Uint8Array.from({length: 4096}, (_, i) => (i < 2048 ? 200 : 20));
  assert.equal(distancia(huella(izquierdaClara), huella(casiIgual)), 0);
  assert.ok(distancia(huella(izquierdaClara), huella(arribaClara)) >= 30);
});

test('momento de cada celda de las hojas de contactos', () => {
  assert.equal(momentoDe(0, 1), 4); // el primer fotograma, a mitad del primer intervalo de 8 s
  assert.equal(momentoDe(1, 1), 4 + 12 * 8);
});

test('peor estado', () => {
  assert.equal(peorEstado(['ok', 'aviso']), 'aviso');
  assert.equal(peorEstado(['ok', 'error', 'aviso']), 'error');
  assert.equal(peorEstado([]), 'ok');
});

test('fueraDe: un tramo casi entero dentro de una tarjeta no cuenta; uno que se sale, sí', () => {
  const tarjetas = [{inicio: 9, duracion: 4.6}];
  assert.deepEqual(fueraDe([{inicio: 9.2, duracion: 4.2}], tarjetas), []);
  assert.deepEqual(fueraDe([{inicio: 20, duracion: 3}], tarjetas), [{inicio: 20, duracion: 3}]);
  assert.deepEqual(fueraDe([{inicio: 11, duracion: 8}], tarjetas), [{inicio: 11, duracion: 8}]);
});

test('parsearLoudnorm lee la medida de la primera pasada (salida real de ffmpeg)', () => {
  const stderr = `[Parsed_loudnorm_0 @ 000001ba54ccb880] \n{\n\t"input_i" : "-11.42",\n\t"input_tp" : "-1.49",\n\t"input_lra" : "5.50",\n\t"input_thresh" : "-21.42",\n\t"output_i" : "-12.18",\n\t"output_tp" : "-1.50",\n\t"output_lra" : "4.90",\n\t"output_thresh" : "-22.18",\n\t"normalization_type" : "dynamic",\n\t"target_offset" : "-1.82"\n}\n[out#0/null @ 000001ba54cca440] video:102KiB`;
  assert.deepEqual(parsearLoudnorm(stderr), {i: '-11.42', tp: '-1.49', lra: '5.50', thresh: '-21.42', offset: '-1.82'});
  assert.equal(parsearLoudnorm(stderr.replace('"-11.42"', '"-inf"')), null);
  assert.equal(parsearLoudnorm('sin medida'), null);
});

test('revisarImagenes nombra los planos de una misma escena por su etiqueta (3.1 y 3.2)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'misreels-planos-'));
  const ruta = path.join(dir, 'a.png');
  spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=64x64', '-frames:v', '1', '-y', ruta]);
  const res = revisarImagenes([
    {escena: 3, etiqueta: '3.1', ruta},
    {escena: 3, etiqueta: '3.2', ruta},
  ]);
  fs.rmSync(dir, {recursive: true, force: true});
  assert.deepEqual(res.map((c) => c.titulo), ['Escenas 3.1 y 3.2 casi idénticas']);
});
