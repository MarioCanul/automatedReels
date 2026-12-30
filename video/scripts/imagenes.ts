// Genera imágenes de escena con una cadena de proveedores (estilo.imagenes.proveedores):
// si uno falla (cuota, saldo, sin credenciales) se prueba el siguiente. Todos reciben
// el mismo prompt con el prefijo/sufijo de estilo fijo, para que el estilo no varíe.
// Credenciales por variables de entorno (o .env): FAL_KEY, FAL_BILLING_KEY (opcional, solo para el saldo),
// CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {estilo} from '../src/estilo.ts';
import type {Canal} from '../src/esquema.ts';

type Proveedor = (prompt: string, ancho: number, alto: number, semilla: number) => Promise<Uint8Array>;
type Entorno = Record<string, string | undefined>;

// Sin "parameter properties" (constructor(readonly x)): Node solo quita tipos y no las admite.
class ErrorHttp extends Error {
  status: number;
  constructor(mensaje: string, status: number) {
    super(mensaje);
    this.status = status;
  }
}

const exigirOk = async (r: Response, quien: string) => {
  if (!r.ok) throw new ErrorHttp(`${quien} HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`, r.status);
  return r;
};

// Errores que no se arreglan reintentando en el mismo render (credenciales, saldo, permisos).
const ERRORES_DE_CUENTA = new Set([401, 402, 403]);

/** Petición a fal con tiempo máximo; reintenta los errores pasajeros (red, timeout, 429, 5xx) con espera creciente. */
const pedirFal = async (f: typeof fetch, url: string, quien: string, log: (m: string) => void, init: RequestInit = {}) => {
  const {intentos, esperaMs, timeoutMs} = estilo.imagenes.reintentosFal;
  for (let i = 1; ; i++) {
    try {
      return await exigirOk(await f(url, {...init, signal: AbortSignal.timeout(timeoutMs)}), quien);
    } catch (e) {
      const pasajero = !(e instanceof ErrorHttp) || e.status === 429 || e.status >= 500;
      if (!pasajero || i >= intentos) throw e;
      const espera = esperaMs * 2 ** (i - 1);
      log(`  [aviso] ${quien} falló (${(e instanceof Error ? e.message : String(e)).slice(0, 80)}); reintento ${i}/${intentos - 1} en ${espera / 1000} s`);
      await new Promise((listo) => setTimeout(listo, espera));
    }
  }
};

const crearProveedores = (f: typeof fetch, env: Entorno, log: (m: string) => void): Record<string, Proveedor | null> => ({
  // FLUX.1 schnell en fal.ai (~$0.003 por megapíxel).
  fal: env.FAL_KEY
    ? async (prompt, ancho, alto, semilla) => {
        const r = await pedirFal(f, 'https://fal.run/fal-ai/flux-1/schnell', 'fal', log, {
          method: 'POST',
          headers: {Authorization: `Key ${env.FAL_KEY}`, 'Content-Type': 'application/json'},
          body: JSON.stringify({prompt, image_size: {width: ancho, height: alto}, seed: semilla, num_images: 1, num_inference_steps: estilo.imagenes.pasos}),
        });
        const {images} = (await r.json()) as {images?: {url: string}[]};
        if (!images?.[0]?.url) throw new Error('fal no devolvió ninguna imagen');
        const img = await pedirFal(f, images[0].url, 'fal (descarga)', log);
        return new Uint8Array(await img.arrayBuffer());
      }
    : null,
  // FLUX.1 schnell en Cloudflare Workers AI (10 000 neuronas gratis al día).
  // shortcut: este modelo no acepta tamaño ni semilla (sale cuadrada y se recorta al encuadre);
  // pasar a flux-2-klein cuando se documenten sus campos multipart.
  cloudflare:
    env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN
      ? async (prompt) => {
          const url = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
          const r = await exigirOk(
            await f(url, {
              method: 'POST',
              headers: {Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json'},
              body: JSON.stringify({prompt, steps: estilo.imagenes.pasos}),
            }),
            'cloudflare',
          );
          const j = (await r.json()) as {result?: {image?: string}; image?: string};
          const b64 = j.result?.image ?? j.image;
          if (!b64) throw new Error('cloudflare no devolvió ninguna imagen');
          return Buffer.from(b64, 'base64');
        }
      : null,
});

// El estilo artístico depende del canal del guion (estilo.canales.<canal>.imagenes).
export const promptCompleto = (prompt: string, canal: Canal = 'entrelineas') => {
  const {prefijo, sufijo} = estilo.canales[canal].imagenes;
  return `${prefijo} ${prompt}. ${sufijo}`;
};

/** Sustituye {Nombre} por la descripción visual fija del personaje, para que se vea igual en todas las escenas. */
export const expandirPersonajes = (prompt: string, personajes: Record<string, string>) =>
  prompt.replace(/\{([^}]+)\}/g, (_, nombre: string) => {
    const descripcion = personajes[nombre];
    if (!descripcion) throw new Error(`El prompt usa {${nombre}} pero no está definido en "personajes" ni en "lugares"`);
    return descripcion;
  });

/**
 * Estado de un render, compartido entre todas sus imágenes: proveedores descartados y el proveedor fijado
 * (el primero que generó una imagen; los demás no se usan para no mezclar estilos en un video).
 * shortcut: no se sabe de qué proveedor vienen las imágenes en caché de renders anteriores; si un render
 * cae a Cloudflare con parte del video ya hecha con fal, se mezclan. Guardar el proveedor junto a la imagen si pasa.
 */
export type EstadoProveedores = {desactivados: Set<string>; fijado?: string};
type Dependencias = {fetch?: typeof fetch; env?: Entorno; log?: (m: string) => void};

/**
 * Saldo de fal en USD, o null si no se puede saber. Usa FAL_BILLING_KEY: una key aparte con el
 * preset BILLING (solo lectura), porque la key de generar (preset API) no puede leer la facturación.
 */
export const consultarSaldoFal = async (f: typeof fetch, env: Entorno, log: (m: string) => void) => {
  if (!env.FAL_BILLING_KEY) return null;
  try {
    const r = await f('https://api.fal.ai/v1/account/billing?expand=credits', {
      headers: {Authorization: `Key ${env.FAL_BILLING_KEY}`},
    });
    if (!r.ok) {
      log(`  [aviso] no se pudo consultar el saldo de fal (HTTP ${r.status}); ¿la key tiene el preset BILLING?`);
      return null;
    }
    const saldo = ((await r.json()) as {credits?: {current_balance?: unknown}}).credits?.current_balance;
    return typeof saldo === 'number' ? saldo : null;
  } catch (e) {
    log(`  [aviso] no se pudo consultar el saldo de fal (${e instanceof Error ? e.message : e})`);
    return null;
  }
};

/**
 * Se llama una vez por render con el número de imágenes que hay que generar (sin las de caché).
 * Si el saldo de fal no cubre su coste más la reserva, fal queda desactivado y se usa el siguiente proveedor.
 */
export const prepararProveedores = async (
  nuevas: number,
  {fetch: f = fetch, env = process.env as Entorno, log = console.log}: Dependencias = {},
): Promise<EstadoProveedores> => {
  const estado: EstadoProveedores = {desactivados: new Set()};
  if (nuevas === 0 || !env.FAL_KEY) return estado;
  const saldo = await consultarSaldoFal(f, env, log);
  const necesario = nuevas * estilo.imagenes.costoFalPorImagen + estilo.imagenes.reservaFal;
  if (saldo === null) {
    log('  saldo fal desconocido → se intentará fal');
  } else if (saldo < necesario) {
    estado.desactivados.add('fal');
    log(`  saldo fal $${saldo.toFixed(2)} insuficiente para ${nuevas} imagen(es) (hacen falta $${necesario.toFixed(2)} con la reserva) → se usa el siguiente proveedor`);
  } else {
    log(`  saldo fal $${saldo.toFixed(2)} → usando fal para ${nuevas} imagen(es)`);
  }
  return estado;
};

/**
 * Genera la imagen en `destino` si no existe (caché: no se paga dos veces).
 * Devuelve el proveedor usado o 'cache'. Si un proveedor falla por credenciales o saldo,
 * queda desactivado en `estado` para el resto del render.
 */
export const generarImagen = async (
  prompt: string,
  tamano: {ancho: number; alto: number},
  destino: string,
  {
    fetch: f = fetch,
    env = process.env as Entorno,
    log = console.log,
    estado = {desactivados: new Set()} as EstadoProveedores,
    canal = 'entrelineas',
  }: Dependencias & {estado?: EstadoProveedores; canal?: Canal} = {},
): Promise<string> => {
  if (fs.existsSync(destino)) return 'cache';
  const disponibles = crearProveedores(f, env, log);
  const errores: string[] = [];
  for (const nombre of estado.fijado ? [estado.fijado] : estilo.imagenes.proveedores) {
    const proveedor = disponibles[nombre];
    if (!proveedor) {
      errores.push(`${nombre}: sin credenciales`);
      continue;
    }
    if (estado.desactivados.has(nombre)) {
      errores.push(`${nombre}: desactivado en este render`);
      continue;
    }
    try {
      const bytes = await proveedor(promptCompleto(prompt, canal), tamano.ancho, tamano.alto, estilo.imagenes.semilla);
      fs.mkdirSync(path.dirname(destino), {recursive: true});
      fs.writeFileSync(destino, bytes);
      estado.fijado = nombre;
      return nombre;
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e);
      errores.push(`${nombre}: ${mensaje}`);
      const deCuenta = e instanceof ErrorHttp && ERRORES_DE_CUENTA.has(e.status);
      if (deCuenta) estado.desactivados.add(nombre);
      if (estado.fijado) break;
      log(`  [aviso] ${nombre} falló (${mensaje.slice(0, 80)}); ${deCuenta ? 'desactivado en este render; ' : ''}probando el siguiente proveedor`);
    }
  }
  if (estado.fijado) {
    throw new Error(
      `${estado.fijado} no pudo generar la imagen y el resto del video ya salió de él: no se cambia de proveedor para no mezclar estilos. ` +
        `Las imágenes hechas quedan en caché; vuelve a lanzar el render.\n  ${errores.join('\n  ')}`,
    );
  }
  throw new Error(`Ningún proveedor pudo generar la imagen:\n  ${errores.join('\n  ')}`);
};

/**
 * Mapa de profundidad de una imagen para el parallax, relativo a public/. El nombre sale del contenido de la
 * imagen y del modelo: misma imagen, mismo mapa (se comparte entre idiomas y orientaciones iguales).
 */
export const rutaProfundidad = (dirPublic: string, id: string, imagen: string) => {
  const hash = createHash('sha1')
    .update(fs.readFileSync(path.join(dirPublic, imagen)))
    .update(estilo.narrado.parallax.profundidad.modelo)
    .digest('hex')
    .slice(0, 10);
  return `escenas/${id}/prof_${hash}.png`;
};

/**
 * Genera en `destino` el mapa de profundidad de `imagen` (Depth Anything en fal; claro = cerca).
 * Devuelve 'cache', 'fal' o null si no se pudo: sin mapa, el parallax mueve la cámara sin capas,
 * así que un fallo aquí nunca para el render.
 */
export const generarProfundidad = async (
  imagen: string,
  destino: string,
  {
    fetch: f = fetch,
    env = process.env as Entorno,
    log = console.log,
    estado = {desactivados: new Set()} as EstadoProveedores,
  }: Dependencias & {estado?: EstadoProveedores} = {},
): Promise<'cache' | 'fal' | null> => {
  if (fs.existsSync(destino)) return 'cache';
  if (!env.FAL_KEY || estado.desactivados.has('fal')) return null;
  try {
    const tipo = /\.png$/i.test(imagen) ? 'image/png' : 'image/jpeg';
    const r = await pedirFal(f, `https://fal.run/${estilo.narrado.parallax.profundidad.modelo}`, 'fal (profundidad)', log, {
      method: 'POST',
      headers: {Authorization: `Key ${env.FAL_KEY}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({image_url: `data:${tipo};base64,${fs.readFileSync(imagen).toString('base64')}`}),
    });
    const {image} = (await r.json()) as {image?: {url?: string}};
    if (!image?.url) throw new Error('fal no devolvió el mapa de profundidad');
    const mapa = await pedirFal(f, image.url, 'fal (descarga de profundidad)', log);
    fs.mkdirSync(path.dirname(destino), {recursive: true});
    fs.writeFileSync(destino, new Uint8Array(await mapa.arrayBuffer()));
    return 'fal';
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e);
    if (e instanceof ErrorHttp && ERRORES_DE_CUENTA.has(e.status)) estado.desactivados.add('fal');
    log(`  [aviso] sin mapa de profundidad (${mensaje.slice(0, 80)}); la cámara se moverá sin capas`);
    return null;
  }
};

// --- clips de video ("animacion": "video") ---

/** Credenciales, saldo o permisos: reintentar en este render no lo arregla. */
export const esErrorDeCuenta = (e: unknown) => e instanceof ErrorHttp && ERRORES_DE_CUENTA.has(e.status);

/**
 * Duración del clip para un plano de `segundos`: la menor que admite el modelo y lo cubre. Si el plano dura más
 * que la mayor, esa con `ritmo` < 1 (el clip se reproduce más despacio para llenar el plano).
 */
export const duracionClip = (segundos: number) => {
  const {duraciones} = estilo.clips;
  const cubre = duraciones.find((d) => d >= segundos);
  const mayor = duraciones[duraciones.length - 1];
  return cubre ? {duracion: cubre, ritmo: 1} : {duracion: mayor, ritmo: mayor / segundos};
};

/** Prompt del clip: qué se mueve en el plano (su `movimiento` o su prompt de imagen) y el tono de movimiento del canal. */
export const promptClip = (movimiento: string | undefined, canal: Canal = 'entrelineas') =>
  `${(movimiento ?? 'The scene comes to life').replace(/\.\s*$/, '')}. ${estilo.canales[canal].movimiento}`;

/**
 * Clip de una imagen, relativo a public/: NN[-P]_<hash>.mp4 junto a sus imágenes. El hash cubre el contenido de la
 * imagen, el prompt, el modelo, la duración y el negativo: el modelo no tiene semilla, así que esta caché es lo
 * único que evita pagar dos veces el mismo clip.
 */
export const rutaClip = (dirPublic: string, id: string, p: {escena: number; plano: number; relativa: string}, prompt: string, duracion: number) => {
  const {modelo, negativo} = estilo.clips;
  const hash = createHash('sha1')
    .update(fs.readFileSync(path.join(dirPublic, p.relativa)))
    .update(`|${prompt}|${modelo}|${duracion}|${negativo}`)
    .digest('hex')
    .slice(0, 10);
  return `escenas/${id}/${String(p.escena + 1).padStart(2, '0')}${p.plano ? `-${p.plano + 1}` : ''}_${hash}.mp4`;
};

/**
 * Anima `imagen` con el modelo de estilo.clips por la cola de fal (envía, sondea hasta COMPLETED, descarga) y lo
 * guarda en `destino`. Devuelve 'cache' si ya existía. Lanza si falla: con esErrorDeCuenta(e), la cuenta no deja
 * generar más clips en este render.
 */
export const generarClip = async (
  imagen: string,
  prompt: string,
  duracion: number,
  destino: string,
  {fetch: f = fetch, env = process.env as Entorno, log = console.log}: Dependencias = {},
): Promise<'cache' | 'fal'> => {
  if (fs.existsSync(destino)) return 'cache';
  if (!env.FAL_KEY) throw new Error('falta FAL_KEY: los clips solo se generan en fal');
  const {modelo, negativo, sondeoMs, esperaMaxMin} = estilo.clips;
  const auth = {Authorization: `Key ${env.FAL_KEY}`};
  const tipo = /\.png$/i.test(imagen) ? 'image/png' : 'image/jpeg';
  const envio = await pedirFal(f, `https://queue.fal.run/${modelo}`, 'fal (clip)', log, {
    method: 'POST',
    headers: {...auth, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      prompt,
      start_image_url: `data:${tipo};base64,${fs.readFileSync(imagen).toString('base64')}`,
      duration: String(duracion),
      negative_prompt: negativo,
      generate_audio: false, // la voz y la música las pone el video
    }),
  });
  const cola = (await envio.json()) as {status_url?: string; response_url?: string};
  if (!cola.status_url || !cola.response_url) throw new Error('fal no devolvió la cola del clip');
  const limite = Date.now() + esperaMaxMin * 60_000;
  for (;;) {
    await new Promise((listo) => setTimeout(listo, sondeoMs));
    const {status} = (await (await pedirFal(f, cola.status_url, 'fal (estado del clip)', log, {headers: auth})).json()) as {status?: string};
    if (status === 'COMPLETED') break;
    if (Date.now() > limite) throw new Error(`el clip lleva más de ${esperaMaxMin} min en la cola de fal (${status})`);
  }
  const res = (await (await pedirFal(f, cola.response_url, 'fal (resultado del clip)', log, {headers: auth})).json()) as {video?: {url?: string}; detail?: unknown};
  if (!res.video?.url) throw new Error(`fal no devolvió el clip${res.detail ? `: ${JSON.stringify(res.detail).slice(0, 150)}` : ''}`);
  const bytes = await (await pedirFal(f, res.video.url, 'fal (descarga del clip)', log)).arrayBuffer();
  fs.mkdirSync(path.dirname(destino), {recursive: true});
  // a un temporal y luego renombrar: un corte a mitad de escritura no deja un clip roto que la caché daría por bueno
  fs.writeFileSync(`${destino}.parcial`, new Uint8Array(bytes));
  fs.renameSync(`${destino}.parcial`, destino);
  return 'fal';
};
