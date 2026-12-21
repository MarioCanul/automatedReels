// Prueba la cadena de proveedores sin red (fetch simulado). Ejecutar: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {estilo} from '../src/estilo.ts';
import {generarImagen, generarProfundidad, prepararProveedores, promptCompleto} from './imagenes.ts';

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
    const {prefijo, sufijo} = estilo.canales.entrelineas.imagenes;
    assert.ok(prompt.startsWith(prefijo) && prompt.includes('un faro en la tormenta') && prompt.endsWith(sufijo));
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

// --- un solo proveedor por render y reintentos de fal ---
(estilo.imagenes.reintentosFal as {esperaMs: number}).esperaMs = 0; // sin esperas reales en las pruebas

test('tras la primera imagen el proveedor queda fijado: si falla, error en vez de mezclar estilos', async () => {
  let falCaido = false;
  const llamadas: string[] = [];
  const fetchFalso = (async (url: string) => {
    llamadas.push(url);
    if (url.includes('fal.run')) return falCaido ? new Response('locked', {status: 403}) : Response.json({images: [{url: 'https://cdn/x.jpg'}]});
    if (url.includes('cloudflare')) return Response.json({result: {image: Buffer.from('CF').toString('base64')}});
    return new Response('FAL');
  }) as typeof fetch;
  const deps = {fetch: fetchFalso, env: credenciales, log: silencio, estado: {desactivados: new Set<string>()}};
  assert.equal(await generarImagen('x', tamano, destino(), deps), 'fal');
  falCaido = true;
  const ruta = destino();
  await assert.rejects(generarImagen('y', tamano, ruta, deps), /no se cambia de proveedor/);
  assert.ok(!llamadas.some((u) => u.includes('cloudflare')));
  assert.equal(fs.existsSync(ruta), false);
});

test('fal: reintenta un 5xx y un fallo de red; un 402 no se reintenta', async () => {
  const respuestas: (() => Response)[] = [
    () => new Response('caído', {status: 503}),
    () => {
      throw new TypeError('fetch failed');
    },
    () => Response.json({images: [{url: 'https://cdn/x.jpg'}]}),
  ];
  let llamadasFal = 0;
  const fetchFalso = (async (url: string) => (url.includes('fal.run') ? respuestas[llamadasFal++]() : new Response('FAL'))) as typeof fetch;
  assert.equal(await generarImagen('x', tamano, destino(), {fetch: fetchFalso, env: {FAL_KEY: 'k'}, log: silencio}), 'fal');
  assert.equal(llamadasFal, 3);

  let llamadas402 = 0;
  const sinSaldo = (async () => (llamadas402++, new Response('Exhausted balance', {status: 402}))) as typeof fetch;
  await assert.rejects(generarImagen('x', tamano, destino(), {fetch: sinSaldo, env: {FAL_KEY: 'k'}, log: silencio}));
  assert.equal(llamadas402, 1);
});

test('profundidad: pide a fal el mapa de la imagen, lo guarda y luego lo reutiliza', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prof-'));
  const imagen = path.join(dir, 'escena.jpg');
  fs.writeFileSync(imagen, 'JPEG');
  const urls: string[] = [];
  let cuerpo: any;
  const fetchFalso = (async (url: string, init?: RequestInit) => {
    urls.push(url);
    if (url.startsWith('https://fal.run/')) {
      cuerpo = JSON.parse(init!.body as string);
      return Response.json({image: {url: 'https://cdn/prof.png'}});
    }
    return new Response('PNG');
  }) as typeof fetch;
  const destino = path.join(dir, 'prof_x.png');
  assert.equal(await generarProfundidad(imagen, destino, {fetch: fetchFalso, env: {FAL_KEY: 'k'}, log: silencio}), 'fal');
  assert.equal(urls[0], `https://fal.run/${estilo.narrado.parallax.profundidad.modelo}`);
  assert.equal(cuerpo.image_url, `data:image/jpeg;base64,${Buffer.from('JPEG').toString('base64')}`);
  assert.equal(fs.readFileSync(destino, 'utf8'), 'PNG');
  assert.equal(await generarProfundidad(imagen, destino, {fetch: fetchFalso, env: {FAL_KEY: 'k'}, log: silencio}), 'cache');
  assert.equal(urls.length, 2);
});

test('profundidad: sin FAL_KEY o sin saldo no para el render (profundidad aproximada)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prof-'));
  const imagen = path.join(dir, 'escena.jpg');
  fs.writeFileSync(imagen, 'JPEG');
  const nada = (async () => assert.fail('no debería llamar a la red')) as typeof fetch;
  assert.equal(await generarProfundidad(imagen, path.join(dir, 'a.png'), {fetch: nada, env: {}, log: silencio}), null);

  const sinSaldo = (async () => new Response('Exhausted balance', {status: 402})) as typeof fetch;
  const estado = {desactivados: new Set<string>()};
  assert.equal(await generarProfundidad(imagen, path.join(dir, 'b.png'), {fetch: sinSaldo, env: {FAL_KEY: 'k'}, log: silencio, estado}), null);
  assert.ok(estado.desactivados.has('fal'));
  assert.ok(!fs.existsSync(path.join(dir, 'b.png')));
});

test('canal: cada canal pone su estilo de imagen; sin canal, el de Entre Líneas (no invalida la caché)', () => {
  const lumi = estilo.canales.lumi.imagenes;
  assert.equal(promptCompleto('a firefly'), `${estilo.canales.entrelineas.imagenes.prefijo} a firefly. ${estilo.canales.entrelineas.imagenes.sufijo}`);
  assert.equal(promptCompleto('a firefly', 'lumi'), `${lumi.prefijo} a firefly. ${lumi.sufijo}`);
});
