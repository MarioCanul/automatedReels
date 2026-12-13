// Prueba la cadena de proveedores sin red (fetch simulado). Ejecutar: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {estilo} from '../src/estilo.ts';
import {generarImagen, prepararProveedores} from './imagenes.ts';

const tamano = {ancho: 768, alto: 1344};
const destino = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'img-')), 'escena.jpg');
const silencio = () => {};
const credenciales = {FAL_KEY: 'k', CLOUDFLARE_ACCOUNT_ID: 'a', CLOUDFLARE_API_TOKEN: 't'};

test('si fal falla por saldo, usa cloudflare y aplica el estilo al prompt', async () => {
  const llamadas: {url: string; body?: string}[] = [];
  const fetchFalso = (async (url: string, init?: RequestInit) => {
    llamadas.push({url, body: init?.body as string});
    if (url.includes('fal.run')) return new Response('Exhausted balance', {status: 402});
    return Response.json({result: {image: Buffer.from('JPEG').toString('base64')}, success: true});
  }) as typeof fetch;

  const ruta = destino();
  const usado = await generarImagen('un faro en la tormenta', tamano, ruta, {fetch: fetchFalso, env: credenciales, log: silencio});

  assert.equal(usado, 'cloudflare');
  assert.equal(fs.readFileSync(ruta, 'utf8'), 'JPEG');
  for (const {body} of llamadas) {
    const {prompt} = JSON.parse(body!);
    assert.ok(prompt.startsWith(estilo.imagenes.prefijo) && prompt.includes('un faro en la tormenta') && prompt.endsWith(estilo.imagenes.sufijo));
  }
});

test('fal correcto: pide el tamaño y la semilla del estilo y descarga la imagen', async () => {
  let cuerpo: any;
  const fetchFalso = (async (url: string, init?: RequestInit) => {
    if (url === 'https://fal.run/fal-ai/flux-1/schnell') {
      cuerpo = JSON.parse(init!.body as string);
      return Response.json({images: [{url: 'https://cdn/x.jpg'}]});
    }
    return new Response('BYTES');
  }) as typeof fetch;

  const ruta = destino();
  assert.equal(await generarImagen('x', tamano, ruta, {fetch: fetchFalso, env: credenciales, log: silencio}), 'fal');
  assert.deepEqual(cuerpo.image_size, {width: 768, height: 1344});
  assert.equal(cuerpo.seed, estilo.imagenes.semilla);
  assert.equal(cuerpo.num_inference_steps, estilo.imagenes.pasos);
  assert.equal(fs.readFileSync(ruta, 'utf8'), 'BYTES');
});

test('sin credenciales falla con un mensaje por proveedor y no escribe nada', async () => {
  const ruta = destino();
  await assert.rejects(
    generarImagen('x', tamano, ruta, {fetch: (async () => assert.fail('no debe llamar')) as typeof fetch, env: {}, log: silencio}),
    /fal: sin credenciales[\s\S]*cloudflare: sin credenciales/,
  );
  assert.equal(fs.existsSync(ruta), false);
});

test('si la imagen ya existe no llama a ningún proveedor (caché)', async () => {
  const ruta = destino();
  fs.writeFileSync(ruta, 'previa');
  const usado = await generarImagen('x', tamano, ruta, {fetch: (async () => assert.fail('no debe llamar')) as typeof fetch, env: credenciales, log: silencio});
  assert.equal(usado, 'cache');
});

test('{Nombre} se sustituye por la descripción del personaje; uno sin definir es un error', async () => {
  const {expandirPersonajes} = await import('./imagenes.ts');
  const personajes = {Marco: 'a rugged grey-haired soldier with a green headband'};
  assert.equal(expandirPersonajes('{Marco} running through a jungle', personajes), 'a rugged grey-haired soldier with a green headband running through a jungle');
  assert.throws(() => expandirPersonajes('{Lucia} at the camp', personajes), /\{Lucia\}.*personajes/);
});

// --- consulta de saldo de fal y desactivación por render ---
const conFacturacion = {...credenciales, FAL_BILLING_KEY: 'b'};

/** fetch simulado: saldo de fal fijo; fal y cloudflare responden bien. Registra qué URLs se llamaron. */
const fetchConSaldo = (saldo: number | null, llamadas: string[]) =>
  (async (url: string) => {
    llamadas.push(url);
    if (url.startsWith('https://api.fal.ai/v1/account/billing')) {
      return saldo === null ? new Response('forbidden', {status: 403}) : Response.json({username: 'yo', credits: {current_balance: saldo, currency: 'USD'}});
    }
    if (url.includes('fal.run')) return Response.json({images: [{url: 'https://cdn/x.jpg'}]});
    if (url.includes('cloudflare')) return Response.json({result: {image: Buffer.from('CF').toString('base64')}});
    return new Response('FAL');
  }) as typeof fetch;

test('saldo suficiente: se usa fal', async () => {
  const llamadas: string[] = [];
  const deps = {fetch: fetchConSaldo(10, llamadas), env: conFacturacion, log: silencio};
  const estado = await prepararProveedores(3, deps);
  assert.equal(await generarImagen('x', tamano, destino(), {...deps, estado}), 'fal');
});

test('saldo insuficiente: fal no recibe ninguna petición de generación', async () => {
  const llamadas: string[] = [];
  const deps = {fetch: fetchConSaldo(0.2, llamadas), env: conFacturacion, log: silencio};
  const estado = await prepararProveedores(3, deps); // 3 × 0.003 + 0.5 de reserva > 0.2
  assert.equal(await generarImagen('x', tamano, destino(), {...deps, estado}), 'cloudflare');
  assert.ok(!llamadas.some((u) => u.includes('fal.run')));
});

test('sin FAL_BILLING_KEY o con la consulta fallida: se intenta fal igualmente', async () => {
  for (const [env, saldo] of [[credenciales, 10], [conFacturacion, null]] as const) {
    const llamadas: string[] = [];
    const deps = {fetch: fetchConSaldo(saldo, llamadas), env, log: silencio};
    const estado = await prepararProveedores(1, deps);
    assert.equal(await generarImagen('x', tamano, destino(), {...deps, estado}), 'fal');
  }
});

test('sin imágenes nuevas no se consulta el saldo', async () => {
  const llamadas: string[] = [];
  await prepararProveedores(0, {fetch: fetchConSaldo(10, llamadas), env: conFacturacion, log: silencio});
  assert.equal(llamadas.length, 0);
});

test('tras un 403 de fal, el resto del render ya no lo llama', async () => {
  let llamadasFal = 0;
  const fetchFalso = (async (url: string) => {
    if (url.includes('fal.run')) {
      llamadasFal++;
      return new Response('{"detail":"User is locked. Reason: Exhausted balance."}', {status: 403});
    }
    return Response.json({result: {image: Buffer.from('CF').toString('base64')}});
  }) as typeof fetch;
  const estado = {desactivados: new Set<string>()};
  for (let i = 0; i < 3; i++) {
    assert.equal(await generarImagen('x', tamano, destino(), {fetch: fetchFalso, env: credenciales, log: silencio, estado}), 'cloudflare');
  }
  assert.equal(llamadasFal, 1);
});
