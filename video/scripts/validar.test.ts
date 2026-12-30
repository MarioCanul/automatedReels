import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {contiene, contarFrases, revisarPrompt, validarGuion} from './validar.ts';

// public/ de mentira con una carpeta de música
const dirPublic = fs.mkdtempSync(path.join(os.tmpdir(), 'misreels-validar-'));
for (const f of ['musica/calma/a.mp3']) {
  fs.mkdirSync(path.dirname(path.join(dirPublic, f)), {recursive: true});
  fs.writeFileSync(path.join(dirPublic, f), '');
}
const conFal = {FAL_KEY: 'x'};

const historia = (extra: Record<string, unknown> = {}) => ({
  formato: 'historia',
  idioma: 'es',
  id: 'prueba',
  animacion: 'parallax',
  musica: 'musica/calma',
  personajes: {Ana: 'a woman in her thirties with short red hair, green coat'},
  escenas: [
    {texto: 'Ana caminaba sola por el puerto cuando el sol se escondía detrás de los barcos viejos.', prompt: '{Ana} walking along an old harbor at sunset, wide shot'},
  ],
  ...extra,
});

const campos = (r: ReturnType<typeof validarGuion>, nivel?: string) => r.problemas.filter((p) => !nivel || p.nivel === nivel).map((p) => p.campo);

test('contiene busca palabras sueltas, no trozos', () => {
  assert.equal(contiene('a rusty sign with text', 'text'), true);
  assert.equal(contiene('rich texture on the wall', 'text'), false);
  assert.equal(contiene('a piano near the window', 'no'), false);
  assert.equal(contiene('he doesn\'t wear armor', "n't"), true);
});

test('contarFrases cuenta por signos de cierre', () => {
  assert.equal(contarFrases('Una. Dos! ¿Tres? Cuatro…'), 4);
});

test('revisarPrompt: estilo, texto, negación y personaje sin definir', () => {
  const p = revisarPrompt('a cartoon {Luis} holding a sign that says hello, without armor', {}, 'escenas.0.prompt');
  assert.deepEqual(p.map((x) => x.nivel), ['error', 'aviso', 'aviso', 'aviso']);
  assert.match(p[0].mensaje, /\{Luis\}/);
  assert.deepEqual(revisarPrompt('{Ana} reading by a fire, close-up', {Ana: 'x'}, 'c'), []);
});

test('un guion correcto no tiene errores ni avisos', () => {
  const r = validarGuion(historia(), {dirPublic, env: conFal});
  assert.ok(r.guion);
  assert.deepEqual(campos(r), []);
});

test('errores del esquema llevan la ruta del campo', () => {
  const r = validarGuion(historia({escenas: [{texto: 'sin imagen ni prompt'}]}), {dirPublic, env: conFal});
  assert.equal(r.guion, null);
  assert.deepEqual(campos(r, 'error'), ['escenas.0']);
});

test('sin proveedor de imágenes es un error; música inexistente también', () => {
  const r = validarGuion(historia({musica: 'musica/epica'}), {dirPublic, env: {}});
  assert.deepEqual(campos(r, 'error').sort(), ['', 'musica']);
});

test('duración muy lejos del objetivo avisa con sugerencia', () => {
  const r = validarGuion(historia({duracionObjetivo: 120}), {dirPublic, env: conFal});
  const aviso = r.problemas.find((p) => p.campo === 'duracionObjetivo');
  assert.equal(aviso?.nivel, 'aviso');
  assert.match(aviso!.sugerencia!, /palabras/);
});

test('escena muy corta y personaje sin usar', () => {
  const r = validarGuion(historia({personajes: {Ana: 'x', Beto: 'y'}, escenas: [{texto: 'Corto.', prompt: '{Ana} at night, close-up'}]}), {dirPublic, env: conFal});
  assert.deepEqual(campos(r, 'aviso'), ['escenas.0.texto']);
  assert.deepEqual(campos(r, 'info'), ['personajes.Beto']);
});

test('la versión en otro idioma con otra ambientación avisa (no comparte imágenes)', () => {
  const en = validarGuion({...historia({ambientacion: 'a medieval port'}), idioma: 'en'}, {dirPublic, env: conFal}).guion!;
  const r = validarGuion(historia({ambientacion: 'a modern port'}), {dirPublic, env: conFal, hermanos: [en]});
  assert.deepEqual(campos(r, 'aviso'), ['ambientacion']);
});

test('reel: demasiadas frases, prompts revisados como en las historias y sin proveedor de imágenes', () => {
  const reel = {
    formato: 'reel',
    idioma: 'es',
    prefijo: 'p',
    animacion: 'parallax',
    musica: 'musica',
    personajes: {Ana: 'a young woman with red hair'},
    items: [
      {texto: 'Uno. Dos. Tres. Cuatro.', prompts: ['wide shot of {Ana} on a cliff at dawn', 'cartoon sunrise']},
      {texto: 'Bien.', prompts: ['close-up of {Beto} smiling']},
    ],
  };
  const r = validarGuion(reel, {dirPublic, env: {}});
  assert.deepEqual(campos(r, 'aviso'), ['items.0.texto', 'items.0.prompts.1']);
  assert.deepEqual(campos(r, 'error'), ['items.1.prompts.0', '']); // {Beto} sin definir y ningún proveedor
  assert.deepEqual(campos(validarGuion(reel, {dirPublic, env: conFal}), 'error'), ['items.1.prompts.0']);
  // sin prompts no hay reel: cada frase necesita al menos una imagen
  assert.equal(validarGuion({...reel, items: [{texto: 'Sola.'}]}, {dirPublic, env: conFal}).guion, null);
});

test('historia: animada y solo vertical por defecto; acepta parallax y horizontal', async () => {
  const {nombreBase, orientacionesDe} = await import('./plan.ts');
  // sin "animacion" es animada: con imágenes en lugar de tomas, el error dice cómo pasar a parallax
  const porDefecto = validarGuion(historia({animacion: undefined}), {dirPublic, env: conFal});
  const normal = porDefecto.guion!;
  assert.ok(normal.formato === 'historia' && normal.animacion === 'animada');
  assert.ok(porDefecto.problemas.some((p) => p.nivel === 'error' && p.campo === 'escenas.0' && p.sugerencia?.includes('"parallax"')));
  assert.deepEqual(orientacionesDe(normal as any), ['vertical']);
  const g = validarGuion(historia({animacion: 'parallax', orientaciones: ['vertical', 'horizontal']}), {dirPublic, env: conFal}).guion!;
  assert.ok(g.formato === 'historia' && g.animacion === 'parallax');
  // el vertical conserva el nombre de siempre; el horizontal lleva la orientación
  assert.deepEqual(orientacionesDe(g as any).map((o) => nombreBase(g, o)), [`${g.id}_es`, `${g.id}_es_horizontal`]);
  for (const animacion of ['zoom', 'video', 'temblor']) assert.ok(validarGuion(historia({animacion}), {dirPublic, env: conFal}).problemas.some((p) => p.campo === 'animacion'));
});
