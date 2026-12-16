import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conVariable, esReel, etiquetasDe, fechaProgramada, leerPublicacion, problemasYoutube, segundosIso, tituloPara} from './redes.ts';

// Mismo formato que salida/<id>_<idioma>_publicacion.md (paso 6 de la skill crear-video), con CRLF de Windows.
const md = `# Prueba (es)

Video: \`prueba_es_yt_tt_ig_fb.mp4\`

## YouTube

**Título:** ¿Qué le agradecerías a tu familia? #Shorts

**Descripción:**
Primera frase.

Imágenes generadas con IA con fines ilustrativos.

#EntreLíneas #Filosofía #Shorts #Familia #Filosofía

## TikTok

Pie de TikTok #EntreLíneas

## Facebook

Hay gestos que aprendimos en casa.

#EntreLíneas #Familia
`.replace(/\n/g, '\r\n');

test('leerPublicacion: título, descripción de YouTube y texto de Facebook', () => {
  const t = leerPublicacion(md);
  assert.equal(t.youtube?.titulo, '¿Qué le agradecerías a tu familia? #Shorts');
  assert.equal(t.youtube?.descripcion, 'Primera frase.\n\nImágenes generadas con IA con fines ilustrativos.\n\n#EntreLíneas #Filosofía #Shorts #Familia #Filosofía');
  assert.equal(t.facebook, 'Hay gestos que aprendimos en casa.\n\n#EntreLíneas #Familia');
  assert.deepEqual(problemasYoutube(t.youtube), []);
});

test('sin sección o sin título, problemasYoutube lo dice', () => {
  assert.equal(leerPublicacion('# Nada\n\n## Facebook\n\nHola').youtube, undefined);
  assert.equal(problemasYoutube(undefined).length, 1);
  assert.equal(problemasYoutube({descripcion: 'x'}).length, 1);
  assert.equal(problemasYoutube({titulo: 'x'.repeat(101), descripcion: 'x'}).length, 1);
});

test('#Shorts solo en el vertical; etiquetas sin # ni repetidas', () => {
  assert.equal(tituloPara('Título #Shorts', 'horizontal'), 'Título');
  assert.equal(tituloPara('Título #Shorts', 'vertical'), 'Título #Shorts');
  assert.deepEqual(etiquetasDe('#EntreLíneas #Filosofía #Shorts #Filosofía'), ['EntreLíneas', 'Filosofía']);
});

test('conVariable sustituye la línea o la añade, sin tocar el resto', () => {
  assert.equal(conVariable('A=1\nYOUTUBE_REFRESH_TOKEN=\nB=2\n', 'YOUTUBE_REFRESH_TOKEN', 'x$1'), 'A=1\nYOUTUBE_REFRESH_TOKEN=x$1\nB=2\n');
  assert.equal(conVariable('A=1', 'C', '3'), 'A=1\nC=3\n');
  assert.equal(conVariable('', 'C', '3'), 'C=3\n');
});

test('Facebook: reel solo en vertical de 3 a 90 s', () => {
  assert.equal(esReel('vertical', 34), true);
  assert.equal(esReel('vertical', 120), false);
  assert.equal(esReel('horizontal', 34), false);
  assert.equal(esReel('vertical', null), false);
});

test('segundosIso: duraciones de la API de YouTube', () => {
  assert.equal(segundosIso('PT1M5S'), 65);
  assert.equal(segundosIso('PT48S'), 48);
  assert.equal(segundosIso('PT3M24S'), 204);
  assert.equal(segundosIso('PT1H'), 3600);
  assert.equal(segundosIso('P1DT2M'), 86520);
  assert.equal(segundosIso('raro'), 0);
});

test('fechaProgramada: hora local a ISO UTC, solo en el futuro y con formato fijo', () => {
  const ahora = new Date('2026-12-16T01:00');
  assert.equal(fechaProgramada('2026-12-16T09:00', ahora), new Date('2026-12-16T09:00').toISOString());
  assert.throws(() => fechaProgramada('2026-12-16T01:10', ahora), /15 minutos/);
  assert.throws(() => fechaProgramada('2026-12-15T09:00', ahora), /futuro/);
  assert.throws(() => fechaProgramada('mañana 9am', ahora), /formato/);
  assert.throws(() => fechaProgramada('2026-13-40T09:00', ahora), /no válida/);
});
