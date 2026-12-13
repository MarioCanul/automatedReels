// Genera imágenes de escena con una cadena de proveedores (estilo.imagenes.proveedores):
// si uno falla (cuota, saldo, sin credenciales) se prueba el siguiente. Todos reciben
// el mismo prompt con el prefijo/sufijo de estilo fijo, para que el estilo no varíe.
// Credenciales solo por variables de entorno: FAL_KEY, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN.
import fs from 'node:fs';
import path from 'node:path';
import {estilo} from '../src/estilo.ts';

type Proveedor = (prompt: string, ancho: number, alto: number, semilla: number) => Promise<Uint8Array>;
type Entorno = Record<string, string | undefined>;

const exigirOk = async (r: Response, quien: string) => {
  if (!r.ok) throw new Error(`${quien} HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
};

const crearProveedores = (f: typeof fetch, env: Entorno): Record<string, Proveedor | null> => ({
  // FLUX.1 schnell en fal.ai (~$0.003 por megapíxel).
  fal: env.FAL_KEY
    ? async (prompt, ancho, alto, semilla) => {
        const r = await exigirOk(
          await f('https://fal.run/fal-ai/flux-1/schnell', {
            method: 'POST',
            headers: {Authorization: `Key ${env.FAL_KEY}`, 'Content-Type': 'application/json'},
            body: JSON.stringify({prompt, image_size: {width: ancho, height: alto}, seed: semilla, num_images: 1}),
          }),
          'fal',
        );
        const {images} = (await r.json()) as {images?: {url: string}[]};
        if (!images?.[0]?.url) throw new Error('fal no devolvió ninguna imagen');
        const img = await exigirOk(await f(images[0].url), 'fal (descarga)');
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
              body: JSON.stringify({prompt, steps: 8}),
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

export const promptCompleto = (prompt: string) => `${estilo.imagenes.prefijo} ${prompt}. ${estilo.imagenes.sufijo}`;

/** Sustituye {Nombre} por la descripción visual fija del personaje, para que se vea igual en todas las escenas. */
export const expandirPersonajes = (prompt: string, personajes: Record<string, string>) =>
  prompt.replace(/\{([^}]+)\}/g, (_, nombre: string) => {
    const descripcion = personajes[nombre];
    if (!descripcion) throw new Error(`El prompt usa {${nombre}} pero no está definido en "personajes"`);
    return descripcion;
  });

/**
 * Genera la imagen en `destino` si no existe (caché: no se paga dos veces).
 * Devuelve el proveedor usado o 'cache'.
 */
export const generarImagen = async (
  prompt: string,
  tamano: {ancho: number; alto: number},
  destino: string,
  {fetch: f = fetch, env = process.env as Entorno, log = console.log} = {},
): Promise<string> => {
  if (fs.existsSync(destino)) return 'cache';
  const disponibles = crearProveedores(f, env);
  const errores: string[] = [];
  for (const nombre of estilo.imagenes.proveedores) {
    const proveedor = disponibles[nombre];
    if (!proveedor) {
      errores.push(`${nombre}: sin credenciales`);
      continue;
    }
    try {
      const bytes = await proveedor(promptCompleto(prompt), tamano.ancho, tamano.alto, estilo.imagenes.semilla);
      fs.mkdirSync(path.dirname(destino), {recursive: true});
      fs.writeFileSync(destino, bytes);
      return nombre;
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e);
      errores.push(`${nombre}: ${mensaje}`);
      log(`  [aviso] ${nombre} falló (${mensaje.slice(0, 80)}); probando el siguiente proveedor`);
    }
  }
  throw new Error(`Ningún proveedor pudo generar la imagen:\n  ${errores.join('\n  ')}`);
};
