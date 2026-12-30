// Subida a YouTube y Facebook con sus API oficiales (solo fetch, sin dependencias).
// Credenciales en .env: ver docs/publicar.md. Lo usa publicar.ts.
import fs from 'node:fs';
import path from 'node:path';
import {estilo} from '../src/estilo.ts';
import type {Canal} from '../src/esquema.ts';
import type {Orientacion} from './plan.ts';

export type Textos = {youtube?: {titulo?: string; descripcion?: string}; facebook?: string};
export type Publicado = {url: string; fecha: string; nota?: string};

/** Secciones `## YouTube` y `## Facebook` de salida/<…>_publicacion.md (formato del paso 6 de la skill). */
export const leerPublicacion = (md: string): Textos => {
  const secciones = new Map<string, string>();
  for (const bloque of md.replace(/\r\n/g, '\n').split(/^## /m).slice(1)) {
    const [cabecera, ...resto] = bloque.split('\n');
    secciones.set(cabecera.trim().toLowerCase(), resto.join('\n').trim());
  }
  const yt = secciones.get('youtube');
  return {
    youtube: yt === undefined ? undefined : {titulo: /^\*\*Título:\*\*[ \t]*(.+)$/m.exec(yt)?.[1].trim(), descripcion: yt.split(/^\*\*Descripción:\*\*[ \t]*$/m)[1]?.trim()},
    facebook: secciones.get('facebook'),
  };
};

/** El título lleva #Shorts para el vertical; en el horizontal sobra. */
export const tituloPara = (titulo: string, o: Orientacion) => (o === 'horizontal' ? titulo.replace(/\s*#Shorts\b/gi, '').trim() : titulo);

/** Hashtags de la descripción como etiquetas de YouTube (sin #Shorts). */
export const etiquetasDe = (texto: string) => [...new Set([...texto.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1]))].filter((t) => t.toLowerCase() !== 'shorts');

/** --reel=N (desde 1): solo ese reel del lote. Falla si no existe, para no publicar otro por error. */
export const soloReel = <T>(reels: T[], n: string): T[] => {
  const elegido = reels[Number(n) - 1];
  if (!elegido) throw new Error(`--reel=${n}: usa un número del 1 al ${reels.length}`);
  return [elegido];
};

/** Límites de YouTube que harían fallar la subida. */
export const problemasYoutube = (t: Textos['youtube']): string[] => {
  if (!t) return ['falta la sección «## YouTube»'];
  const p: string[] = [];
  if (!t.titulo) p.push('falta la línea «**Título:** …»');
  else if (t.titulo.length > 100 || /[<>]/.test(t.titulo)) p.push('el título pasa de 100 caracteres o lleva < >');
  if (!t.descripcion) p.push('falta «**Descripción:**» con el texto debajo');
  else if (Buffer.byteLength(t.descripcion) > 5000 || /[<>]/.test(t.descripcion)) p.push('la descripción pasa de 5000 bytes o lleva < >');
  return p;
};

/** Duración ISO 8601 de la API de YouTube ("PT1M5S", "P1DT2H") en segundos; 0 si no se entiende. */
export const segundosIso = (d: string) => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(d);
  return m ? (+(m[1] ?? 0) * 24 + +(m[2] ?? 0)) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : 0;
};

/**
 * Fecha de --programar ("2026-12-17T09:00", hora local de este equipo) en ISO UTC, como la pide YouTube en publishAt.
 * Falla si no se entiende o si no es al menos 15 minutos en el futuro (YouTube rechaza fechas pasadas).
 */
export const fechaProgramada = (texto: string, ahora = new Date()): string => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(texto)) throw new Error(`--programar=${texto}: usa el formato AAAA-MM-DDTHH:MM, p. ej. 2026-12-17T09:00`);
  const fecha = new Date(texto); // sin zona: hora local
  if (Number.isNaN(fecha.getTime())) throw new Error(`--programar=${texto}: fecha no válida`);
  if (fecha.getTime() - ahora.getTime() < 15 * 60_000) throw new Error(`--programar=${texto}: tiene que ser al menos 15 minutos en el futuro`);
  return fecha.toISOString();
};

/** Pone CLAVE=valor en el texto de un .env: sustituye la línea si existe, si no la añade al final. */
export const conVariable = (texto: string, clave: string, valor: string) => {
  const re = new RegExp(`^${clave}=.*$`, 'm');
  return re.test(texto) ? texto.replace(re, () => `${clave}=${valor}`) : `${texto}${texto && !texto.endsWith('\n') ? '\n' : ''}${clave}=${valor}\n`;
};

/** Variables de entorno que faltan para cada red. */
export const faltan = {
  youtube: (canal: Canal = 'entrelineas') => {
    const {cliente, secreto, token} = estilo.canales[canal].youtube;
    return [cliente, secreto, token].filter((v) => !process.env[v]);
  },
  facebook: (canal: Canal = 'entrelineas') => Object.values(estilo.canales[canal].facebook).filter((v) => !process.env[v]),
};

const fallo = async (red: string, paso: string, r: Response) => new Error(`${red} (${paso}): HTTP ${r.status} ${(await r.text()).slice(0, 400)}`);

// Cada canal tiene su permiso en .env (estilo.canales.<canal>.youtube.token).
export const tokenYoutube = async (canal: Canal = 'entrelineas') => {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env[estilo.canales[canal].youtube.cliente]!,
      client_secret: process.env[estilo.canales[canal].youtube.secreto]!,
      refresh_token: process.env[estilo.canales[canal].youtube.token]!,
      grant_type: 'refresh_token',
    }),
  });
  if (!r.ok) throw new Error(`YouTube: el permiso caducó o se revocó (${(await fallo('YouTube', 'token', r)).message}). Repite: npm run publicar -- --autorizar-youtube --canal=${canal}`);
  return ((await r.json()) as {access_token: string}).access_token;
};

/** Subida reanudable de YouTube: crea el video con sus datos y luego envía el archivo. */
// `publicarEn` (ISO UTC, de fechaProgramada): sube el video privado y YouTube lo hace público a esa hora.
export const subirYoutube = async (
  archivo: string,
  t: {titulo: string; descripcion: string},
  idioma: string,
  o: Orientacion,
  publicarEn?: string,
  canal: Canal = 'entrelineas',
): Promise<Publicado> => {
  const token = await tokenYoutube(canal);
  const cfg = {...estilo.publicacion.youtube, ...estilo.canales[canal].youtube};
  const inicio = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(fs.statSync(archivo).size),
      'X-Upload-Content-Type': 'video/mp4',
    },
    body: JSON.stringify({
      snippet: {title: t.titulo, description: t.descripcion, tags: etiquetasDe(t.descripcion), categoryId: cfg.categoria, defaultLanguage: idioma, defaultAudioLanguage: idioma},
      // containsSyntheticMedia: el aviso de «contenido alterado o sintético» (imágenes y voz generadas)
      status: {
        ...(publicarEn ? {privacyStatus: 'private', publishAt: publicarEn} : {privacyStatus: cfg.privacidad}),
        selfDeclaredMadeForKids: cfg.paraNinos, // canal infantil: sin comentarios ni anuncios personalizados (COPPA)
        containsSyntheticMedia: true,
      },
    }),
  });
  const sesion = inicio.headers.get('location');
  if (!inicio.ok || !sesion) throw await fallo('YouTube', 'inicio', inicio);
  const subida = await fetch(sesion, {method: 'PUT', headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'video/mp4'}, body: await fs.openAsBlob(archivo)});
  if (!subida.ok) throw await fallo('YouTube', 'subida', subida);
  const v = (await subida.json()) as {id: string; status?: {privacyStatus?: string; publishAt?: string}};
  const esperada = publicarEn ? 'private' : cfg.privacidad;
  return {
    url: o === 'vertical' ? `https://youtube.com/shorts/${v.id}` : `https://youtu.be/${v.id}`,
    fecha: new Date().toISOString(),
    nota:
      v.status?.privacyStatus && v.status.privacyStatus !== esperada
        ? `quedó como ${v.status.privacyStatus}`
        : publicarEn
          ? v.status?.publishAt
            ? `programado para ${new Date(v.status.publishAt).toLocaleString('es-MX')}`
            : 'YouTube no confirmó la hora programada: revísala en YouTube Studio'
          : undefined,
  };
};

const graph = (ruta: string, host = 'graph.facebook.com') => `https://${host}/${estilo.publicacion.facebook.versionGraph}/${ruta}`;

/** Los Reels de la API admiten de 3 a 90 s; lo demás va como video normal de la página. */
export const esReel = (o: Orientacion, segundos: number | null) => o === 'vertical' && segundos !== null && segundos >= 3 && segundos <= 90;

/** Reel (subida en tres pasos) o video de la página, según esReel. */
// Cada canal publica en su propia página (estilo.canales.<canal>.facebook).
export const subirFacebook = async (archivo: string, texto: string, reel: boolean, canal: Canal = 'entrelineas'): Promise<Publicado> => {
  const cfg = estilo.canales[canal].facebook;
  const pagina = process.env[cfg.pagina]!;
  const token = process.env[cfg.token]!;
  const video = await fs.openAsBlob(archivo, {type: 'video/mp4'});
  if (!reel) {
    const form = new FormData();
    form.set('access_token', token);
    form.set('description', texto);
    form.set('source', video, path.basename(archivo));
    const r = await fetch(graph(`${pagina}/videos`, 'graph-video.facebook.com'), {method: 'POST', body: form});
    if (!r.ok) throw await fallo('Facebook', 'video', r);
    const {id} = (await r.json()) as {id: string};
    return {url: `https://www.facebook.com/${pagina}/videos/${id}`, fecha: new Date().toISOString()};
  }
  const inicio = await fetch(graph(`${pagina}/video_reels`), {method: 'POST', body: new URLSearchParams({upload_phase: 'start', access_token: token})});
  if (!inicio.ok) throw await fallo('Facebook', 'inicio del reel', inicio);
  const {video_id, upload_url} = (await inicio.json()) as {video_id: string; upload_url: string};
  const subida = await fetch(upload_url, {method: 'POST', headers: {Authorization: `OAuth ${token}`, offset: '0', file_size: String(video.size), 'Content-Type': 'application/octet-stream'}, body: video});
  if (!subida.ok) throw await fallo('Facebook', 'subida del reel', subida);
  const fin = await fetch(graph(`${pagina}/video_reels`), {
    method: 'POST',
    // is_ai_generated: el aviso de Meta de contenido creado con IA
    body: new URLSearchParams({upload_phase: 'finish', video_id, video_state: 'PUBLISHED', description: texto, is_ai_generated: 'true', access_token: token}),
  });
  if (!fin.ok) throw await fallo('Facebook', 'publicación del reel', fin);
  return {url: `https://www.facebook.com/reel/${video_id}`, fecha: new Date().toISOString()};
};
