// Vistas, me gusta y comentarios de cada video del canal de YouTube, del más visto al menos visto.
// Uso: npm run estadisticas [-- --canal=lumi]   (por defecto, entrelineas)
// Necesita el permiso de lectura: si el de .env es anterior (solo subida), repite npm run publicar -- --autorizar-youtube
import {estilo} from '../src/estilo.ts';
import type {Canal as NombreCanal} from '../src/esquema.ts';
import {faltan, segundosIso, tokenYoutube} from './redes.ts';

type Lista<T> = {items?: T[]; nextPageToken?: string};
type Video = {
  id: string;
  snippet: {title: string; publishedAt: string};
  statistics: {viewCount?: string; likeCount?: string; commentCount?: string};
  contentDetails: {duration: string};
  status: {privacyStatus: string};
};

const main = async () => {
  const cuenta = (process.argv.find((a) => a.startsWith('--canal='))?.split('=')[1] ?? 'entrelineas') as NombreCanal;
  if (!(cuenta in estilo.canales)) throw new Error(`--canal=${cuenta}: no existe; canales: ${Object.keys(estilo.canales).join(', ')}`);
  const sin = faltan.youtube(cuenta);
  if (sin.length) throw new Error(`Faltan en .env: ${sin.join(', ')} (ver docs/publicar.md)`);
  const token = await tokenYoutube(cuenta);
  const api = async <T>(ruta: string, params: Record<string, string>): Promise<Lista<T>> => {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/${ruta}?${new URLSearchParams(params)}`, {headers: {Authorization: `Bearer ${token}`}});
    if (r.status === 403 && (await r.clone().text()).includes('insufficient')) {
      throw new Error(`El permiso de .env es solo de subida. Repite: npm run publicar -- --autorizar-youtube --canal=${cuenta}`);
    }
    if (!r.ok) throw new Error(`YouTube (${ruta}): HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
    return r.json() as Promise<Lista<T>>;
  };

  type Canal = {snippet: {title: string}; statistics: {subscriberCount?: string; viewCount: string; videoCount: string}; contentDetails: {relatedPlaylists: {uploads: string}}};
  const canal = (await api<Canal>('channels', {part: 'snippet,statistics,contentDetails', mine: 'true'})).items?.[0];
  if (!canal) throw new Error('La cuenta autorizada no tiene canal de YouTube.');

  // la lista «subidas» del canal tiene todos sus videos, también los privados (la cuenta es la dueña)
  const ids: string[] = [];
  let pagina: string | undefined;
  do {
    const r = await api<{contentDetails: {videoId: string}}>('playlistItems', {
      part: 'contentDetails',
      playlistId: canal.contentDetails.relatedPlaylists.uploads,
      maxResults: '50',
      ...(pagina ? {pageToken: pagina} : {}),
    });
    ids.push(...(r.items ?? []).map((i) => i.contentDetails.videoId));
    pagina = r.nextPageToken;
  } while (pagina);

  const videos: Video[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    videos.push(...((await api<Video>('videos', {part: 'snippet,statistics,contentDetails,status', id: ids.slice(i, i + 50).join(',')})).items ?? []));
  }

  const s = canal.statistics;
  console.log(`${canal.snippet.title}: ${s.subscriberCount ?? 'oculto'} suscriptores · ${s.viewCount} vistas · ${s.videoCount} videos\n`);
  const n = (v?: string) => (v ?? '–').padStart(6);
  console.log(`${'vistas'.padStart(6)} ${'likes'.padStart(6)} ${'coment'.padStart(6)}  dur.   publicado   título`);
  for (const v of videos.sort((a, b) => +(b.statistics.viewCount ?? 0) - +(a.statistics.viewCount ?? 0))) {
    const seg = segundosIso(v.contentDetails.duration);
    const dur = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`.padStart(5);
    const privado = v.status.privacyStatus === 'public' ? '' : ` [${v.status.privacyStatus}]`;
    console.log(`${n(v.statistics.viewCount)} ${n(v.statistics.likeCount)} ${n(v.statistics.commentCount)}  ${dur}  ${v.snippet.publishedAt.slice(0, 10)}  ${v.snippet.title}${privado}`);
  }
};

main().catch((e) => {
  console.error(`[error] ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
