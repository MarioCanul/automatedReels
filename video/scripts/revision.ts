// Revisión automática: imágenes de escena antes de pagar la voz, y cada MP4 tras el render
// (formato, duración, volumen, tramos negros, imagen congelada, silencios y, si hay credenciales, una revisión
// visual con Claude de hojas de contactos). Avisa; no borra ni bloquea nada.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import {estilo} from '../src/estilo.ts';

export type Estado = 'ok' | 'aviso' | 'error';
export type Comprobacion = {id: string; estado: Estado; titulo: string; detalle: string; momento?: number; escena?: number};
export type Fotograma = {hoja: string; celda: number; momento: number; estado: Estado; tipo: string; descripcion: string};
export type Informe = {
  archivo: string;
  fecha: string;
  estado: Estado;
  comprobaciones: Comprobacion[];
  hojas: string[]; // rutas relativas a salida/
  fotogramas: Fotograma[]; // problemas que vio la revisión visual
  costeRevision: number; // USD reales de la revisión visual
};

const rv = estilo.revision;

export const peorEstado = (estados: Estado[]): Estado => (estados.includes('error') ? 'error' : estados.includes('aviso') ? 'aviso' : 'ok');

const ffmpeg = (args: string[], binario = 'ffmpeg') => {
  const r = spawnSync(binario, args, {encoding: 'buffer', maxBuffer: 64 * 1024 * 1024});
  if (r.error) throw new Error(`No se pudo ejecutar ${binario}: ${r.error.message}`);
  return {status: r.status, stdout: r.stdout, stderr: r.stderr.toString('utf8')};
};

// ---------- imágenes ----------

/** Brillo medio y rango (percentiles 2–98, para que unos pocos píxeles no cuenten) de una imagen en gris. */
export const estadisticasGris = (px: Uint8Array) => {
  const orden = Float64Array.from(px).sort();
  const media = px.reduce((s, v) => s + v, 0) / px.length;
  return {media, rango: orden[Math.floor(px.length * 0.98)] - orden[Math.floor(px.length * 0.02)]};
};

/** Huella de 64 bits (aHash) de una imagen gris de 64×64: cada bit, si su bloque de 8×8 es más claro que la media. */
export const huella = (px: Uint8Array): bigint => {
  const bloques = Array.from({length: 64}, (_, b) => {
    const [by, bx] = [Math.floor(b / 8), b % 8];
    let suma = 0;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) suma += px[(by * 8 + y) * 64 + bx * 8 + x];
    return suma / 64;
  });
  const media = bloques.reduce((s, v) => s + v, 0) / 64;
  return bloques.reduce((h, v, i) => (v > media ? h | (1n << BigInt(i)) : h), 0n);
};

export const distancia = (a: bigint, b: bigint) => {
  let x = a ^ b;
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
};

/** Píxeles de la imagen reducida a 64×64 en gris (4096 bytes). */
const gris64 = (ruta: string) => {
  const r = ffmpeg(['-v', 'error', '-i', ruta, '-vf', 'scale=64:64,format=gray', '-f', 'rawvideo', '-']);
  if (r.status !== 0 || r.stdout.length !== 4096) throw new Error(`ffmpeg no pudo leer ${ruta}: ${r.stderr.slice(0, 200)}`);
  return new Uint8Array(r.stdout);
};

/**
 * Imágenes casi negras, vacías o casi idénticas entre escenas distintas. Se llama tras generarlas y antes de la voz,
 * para cambiar el prompt de esa escena sin haber pagado voz ni render.
 */
// `etiqueta` nombra la imagen en los avisos ("3.2" = segundo plano de la escena 3); sin ella, el número de escena.
export const revisarImagenes = (imagenes: {escena: number; ruta: string; etiqueta?: string}[]): Comprobacion[] => {
  const {oscura, plana, parecidas} = rv.imagen;
  const res: Comprobacion[] = [];
  const vistas: {nombre: string; h: bigint}[] = [];
  for (const {escena, ruta, etiqueta} of imagenes) {
    const nombre = etiqueta ?? String(escena);
    const px = gris64(ruta);
    const {media, rango} = estadisticasGris(px);
    if (media < oscura) res.push({id: 'imagen-oscura', estado: 'aviso', escena, titulo: `Imagen de la escena ${nombre} casi negra`, detalle: `Brillo medio ${Math.round(media)}/255: cambia su prompt (más luz en la escena) y vuelve a generarla.`});
    else if (rango < plana) res.push({id: 'imagen-plana', estado: 'aviso', escena, titulo: `Imagen de la escena ${nombre} casi vacía`, detalle: `Apenas tiene contraste (rango ${Math.round(rango)}/255): revisa que no sea un fondo liso.`});
    const h = huella(px);
    const igual = vistas.find((v) => distancia(v.h, h) <= parecidas);
    if (igual) res.push({id: 'imagen-repetida', estado: 'aviso', escena, titulo: `Escenas ${igual.nombre} y ${nombre} casi idénticas`, detalle: 'Varía el encuadre, el lugar o la acción de una de las dos.'});
    vistas.push({nombre, h});
  }
  if (!res.length) res.push({id: 'imagenes', estado: 'ok', titulo: 'Imágenes', detalle: `${imagenes.length} revisadas: ninguna negra, vacía ni repetida.`});
  return res;
};

// ---------- video ----------

/** Volumen integrado (LUFS) y pico real (dBTP) del resumen de ebur128. */
export const parsearEbur128 = (stderr: string) => {
  const resumen = stderr.slice(stderr.lastIndexOf('Summary:'));
  const num = (re: RegExp) => {
    const m = resumen.match(re);
    return m ? Number(m[1]) : null;
  };
  return {lufs: num(/I:\s+(-?[\d.]+) LUFS/), pico: num(/Peak:\s+(-?[\d.]+) dBFS/)};
};

/** Medidas de la primera pasada de loudnorm (print_format=json), listas para la segunda; null si no salen. */
export const parsearLoudnorm = (stderr: string) => {
  const json = stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1);
  try {
    const m = JSON.parse(json) as Record<string, string>;
    const valores = {i: m.input_i, tp: m.input_tp, lra: m.input_lra, thresh: m.input_thresh, offset: m.target_offset};
    // ffmpeg da "-inf" en un audio mudo: con eso la segunda pasada no sirve
    return Object.values(valores).every((v) => Number.isFinite(Number(v))) ? valores : null;
  } catch {
    return null;
  }
};

export type Tramo = {inicio: number; duracion: number};

export const parsearNegros = (stderr: string): Tramo[] =>
  [...stderr.matchAll(/black_start:(-?[\d.]+) black_end:[\d.]+ black_duration:([\d.]+)/g)].map((m) => ({inicio: Number(m[1]), duracion: Number(m[2])}));

/** Empareja inicios y duraciones en orden; un tramo que dura hasta el final del archivo no trae duración: llega a `fin`. */
const emparejar = (inicios: number[], duraciones: number[], fin: number): Tramo[] =>
  inicios.map((inicio, i) => ({inicio, duracion: duraciones[i] ?? fin - inicio})).filter((t) => t.duracion > 0);

export const parsearSilencios = (stderr: string, fin: number): Tramo[] =>
  emparejar(
    [...stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, Number(m[1]))),
    [...stderr.matchAll(/silence_duration: ([\d.]+)/g)].map((m) => Number(m[1])),
    fin,
  );

export const parsearCongelados = (stderr: string, fin: number): Tramo[] =>
  emparejar(
    [...stderr.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => Number(m[1])),
    [...stderr.matchAll(/freeze_duration: ([\d.]+)/g)].map((m) => Number(m[1])),
    fin,
  );

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const tramos = (id: string, titulo: string, lista: Tramo[], que: string, ninguno: string): Comprobacion[] =>
  lista.length
    ? lista.map((t) => ({id, estado: 'aviso' as const, titulo, detalle: `${que} de ${t.duracion.toFixed(1)} s en ${mmss(t.inicio)}.`, momento: t.inicio}))
    : [{id, estado: 'ok', titulo, detalle: ninguno}];

type Esperado = {
  ancho: number;
  alto: number;
  fps: number;
  segundosEstimados?: number;
  estaticos?: Tramo[]; // portada y tarjetas de capítulo: quietas y casi negras a propósito
};

/** Quita los tramos que caen casi enteros (80 %) dentro de un tramo estático esperado. */
export const fueraDe = (lista: Tramo[], estaticos: Tramo[]) =>
  lista.filter((t) => {
    const solape = estaticos.reduce((s, e) => s + Math.max(0, Math.min(t.inicio + t.duracion, e.inicio + e.duracion) - Math.max(t.inicio, e.inicio)), 0);
    return solape < t.duracion * 0.8;
  });

/** Duración en segundos de un archivo de audio o video (ffprobe), o null si no se puede leer. */
export const duracionDe = (archivo: string) => {
  const r = ffmpeg(['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', archivo], 'ffprobe');
  const d = Number(r.stdout.toString('utf8').trim());
  return r.status === 0 && Number.isFinite(d) ? d : null;
};

/** Formato, duración, volumen y tramos raros del MP4, en una pasada de ffprobe y otra de ffmpeg. */
export const revisarTecnica = (archivo: string, esperado: Esperado): Comprobacion[] => {
  const res: Comprobacion[] = [];
  const probe = ffmpeg(['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate:format=duration', '-of', 'json', archivo], 'ffprobe');
  if (probe.status !== 0) return [{id: 'archivo', estado: 'error', titulo: 'Archivo', detalle: `ffprobe no pudo leerlo: ${probe.stderr.slice(0, 200)}`}];
  const info = JSON.parse(probe.stdout.toString('utf8')) as {streams: {codec_type: string; codec_name: string; width?: number; height?: number; r_frame_rate?: string; sample_rate?: string}[]; format: {duration: string}};
  const v = info.streams.find((s) => s.codec_type === 'video');
  const a = info.streams.find((s) => s.codec_type === 'audio');
  const [num, den] = (v?.r_frame_rate ?? '0/1').split('/').map(Number);
  const fps = num / den;
  const formatoOk = v?.codec_name === 'h264' && v.width === esperado.ancho && v.height === esperado.alto && Math.abs(fps - esperado.fps) < 0.01;
  res.push({
    id: 'formato',
    estado: formatoOk ? 'ok' : 'error',
    titulo: 'Formato de video',
    detalle: v ? `${v.codec_name} ${v.width}×${v.height} a ${Math.round(fps * 100) / 100} fps${formatoOk ? '' : ` (se esperaba h264 ${esperado.ancho}×${esperado.alto} a ${esperado.fps} fps)`}` : 'No tiene pista de video.',
  });
  res.push({id: 'audio', estado: a ? 'ok' : 'error', titulo: 'Pista de audio', detalle: a ? `${a.codec_name} a ${Number(a.sample_rate) / 1000} kHz` : 'No tiene audio.'});
  const segundos = Number(info.format.duration);
  if (esperado.segundosEstimados) {
    const desvio = (segundos - esperado.segundosEstimados) / esperado.segundosEstimados;
    res.push({
      id: 'duracion',
      estado: Math.abs(desvio) > rv.toleranciaDuracion ? 'aviso' : 'ok',
      titulo: 'Duración',
      detalle: `${mmss(segundos)} real frente a ~${mmss(esperado.segundosEstimados)} estimada (${desvio > 0 ? '+' : ''}${Math.round(desvio * 100)} %).`,
    });
  }

  const {video: lim} = rv;
  const filtros = [
    `[0:v]blackdetect=d=${lim.negroSegundos},freezedetect=d=${lim.congeladoSegundos}[v]`,
    ...(a ? [`[0:a]silencedetect=n=-45dB:d=${lim.silencioSegundos},ebur128=peak=true:framelog=quiet[a]`] : []),
  ].join(';');
  const pasada = ffmpeg(['-hide_banner', '-nostats', '-i', archivo, '-filter_complex', filtros, '-map', '[v]', ...(a ? ['-map', '[a]'] : []), '-f', 'null', '-']);
  if (pasada.status !== 0) {
    res.push({id: 'analisis', estado: 'aviso', titulo: 'Análisis de imagen y sonido', detalle: `ffmpeg falló: ${pasada.stderr.slice(-200)}`});
    return res;
  }
  if (a) {
    const {lufs, pico} = parsearEbur128(pasada.stderr);
    const okVol = lufs !== null && Math.abs(lufs - estilo.audio.lufs) <= lim.lufs;
    const okPico = pico !== null && pico <= estilo.audio.picoDb + 0.5; // el pico real medido varía unas décimas
    res.push({
      id: 'volumen',
      estado: okVol && okPico ? 'ok' : 'aviso',
      titulo: 'Volumen',
      detalle: `${lufs ?? '?'} LUFS (objetivo ${estilo.audio.lufs} ± ${lim.lufs}), pico ${pico ?? '?'} dBTP (máx. ${estilo.audio.picoDb}).`,
    });
    res.push(...tramos('silencio', 'Silencios', parsearSilencios(pasada.stderr, segundos), 'Silencio', 'Sin silencios largos.'));
  }
  const estaticos = esperado.estaticos ?? [];
  res.push(...tramos('negro', 'Tramos negros', fueraDe(parsearNegros(pasada.stderr), estaticos), 'Tramo negro', 'Sin tramos negros largos.'));
  res.push(...tramos('congelado', 'Imagen congelada', fueraDe(parsearCongelados(pasada.stderr, segundos), estaticos), 'Imagen quieta', 'Sin imágenes quietas largas.'));
  return res;
};

/** Hojas de contactos: un fotograma cada `segundosPorFotograma`, 12 por hoja. Devuelve las rutas creadas. */
export const crearHojas = (archivo: string, destinoBase: string, vertical: boolean): string[] => {
  const n = rv.visual.segundosPorFotograma;
  const [escala, tile] = vertical ? ['270:-2', '6x2'] : ['480:-2', '4x3'];
  fs.mkdirSync(path.dirname(destinoBase), {recursive: true});
  for (const f of fs.readdirSync(path.dirname(destinoBase))) {
    if (f.startsWith(`${path.basename(destinoBase)}_hoja_`)) fs.rmSync(path.join(path.dirname(destinoBase), f));
  }
  // el primer fotograma, a mitad del primer intervalo: el segundo 0 sale negro por el fundido de entrada
  const r = ffmpeg(['-v', 'error', '-y', '-ss', String(n / 2), '-i', archivo, '-vf', `fps=1/${n},scale=${escala},tile=${tile}`, '-q:v', '4', `${destinoBase}_hoja_%02d.jpg`]);
  if (r.status !== 0) throw new Error(`ffmpeg no pudo crear las hojas: ${r.stderr.slice(0, 200)}`);
  return fs
    .readdirSync(path.dirname(destinoBase))
    .filter((f) => f.startsWith(`${path.basename(destinoBase)}_hoja_`))
    .sort()
    .map((f) => path.join(path.dirname(destinoBase), f));
};

/** Momento (s) del fotograma `celda` (1–12) de la hoja `indiceHoja` (0…). */
export const momentoDe = (indiceHoja: number, celda: number) => {
  const n = rv.visual.segundosPorFotograma;
  return n / 2 + (indiceHoja * 12 + celda - 1) * n;
};

const esquemaVisual = {
  type: 'object',
  additionalProperties: false,
  required: ['problemas'],
  properties: {
    problemas: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['hoja', 'celda', 'tipo', 'gravedad', 'descripcion'],
        properties: {
          hoja: {type: 'integer', description: 'Número de hoja, desde 1'},
          celda: {type: 'integer', description: 'Celda dentro de la hoja, de 1 a 12, de izquierda a derecha y de arriba abajo'},
          tipo: {type: 'string', enum: ['texto_en_imagen', 'anatomia', 'subtitulo_tapa', 'logo_tapado', 'incoherencia', 'imagen_rota', 'otro']},
          gravedad: {type: 'string', enum: ['aviso', 'error']},
          descripcion: {type: 'string', description: 'Qué se ve mal, en español, en una frase'},
        },
      },
    },
  },
};

const instrucciones = (vertical: boolean) => `Eres el revisor de calidad de videos cortos narrados para redes sociales (${vertical ? '9:16' : '16:9'}).
Te paso hojas de contactos: cada hoja tiene 12 fotogramas del mismo video en orden, de izquierda a derecha y de arriba abajo.
El estilo es fijo y correcto: fotografía cinematográfica cálida y realista, subtítulos blancos con contorno negro y la palabra activa en ámbar en el tercio inferior, logo pequeño arriba a la derecha, tarjetas de título sobre fondo casi negro. No lo comentes.
Señala solo problemas que un espectador notaría:
- texto_en_imagen: letras, carteles o garabatos dentro de la imagen (los subtítulos y las tarjetas de título no cuentan);
- anatomia: caras, manos o cuerpos deformes;
- subtitulo_tapa: el subtítulo tapa la cara o el sujeto principal;
- logo_tapado: algo importante queda bajo el logo;
- incoherencia: un personaje recurrente cambia de aspecto entre fotogramas sin motivo, o un objeto fuera de época;
- imagen_rota: imagen corrupta, vacía o con artefactos.
Usa "error" solo si el problema arruina el fotograma; si no, "aviso". Si todo está bien, devuelve una lista vacía.`;

/** Revisión visual con Claude. Devuelve null si no hay credenciales o la llamada falla (nunca bloquea). */
export const revisarVisual = async (hojas: string[], vertical: boolean, log: (m: string) => void = console.log) => {
  if (!rv.visual.activada || !hojas.length) return null;
  try {
    const client = new Anthropic();
    const respuesta = await client.beta.messages.create({
      model: rv.visual.modelo,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default', // si el modelo declina, el servidor reintenta con otro sin otra llamada
      output_config: {effort: 'medium', format: {type: 'json_schema', schema: esquemaVisual}},
      messages: [
        {
          role: 'user',
          content: [
            ...hojas.flatMap((h, i) => [
              {type: 'text' as const, text: `Hoja ${i + 1}:`},
              {type: 'image' as const, source: {type: 'base64' as const, media_type: 'image/jpeg' as const, data: fs.readFileSync(h).toString('base64')}},
            ]),
            {type: 'text' as const, text: instrucciones(vertical)},
          ],
        },
      ],
    });
    const {entrada, salida} = rv.visual.precioMTok;
    const coste = (respuesta.usage.input_tokens * entrada + respuesta.usage.output_tokens * salida) / 1e6;
    if (respuesta.stop_reason === 'refusal') {
      log('  [aviso] la revisión visual fue rechazada por el modelo; se omite');
      return null;
    }
    const texto = respuesta.content.find((b) => b.type === 'text');
    if (!texto || texto.type !== 'text') return null;
    const {problemas} = JSON.parse(texto.text) as {problemas: {hoja: number; celda: number; tipo: string; gravedad: 'aviso' | 'error'; descripcion: string}[]};
    const fotogramas: Fotograma[] = problemas
      .filter((p) => p.hoja >= 1 && p.hoja <= hojas.length && p.celda >= 1 && p.celda <= 12)
      .map((p) => ({hoja: hojas[p.hoja - 1], celda: p.celda, momento: momentoDe(p.hoja - 1, p.celda), estado: p.gravedad, tipo: p.tipo, descripcion: p.descripcion}));
    return {fotogramas, coste};
  } catch (e) {
    const mensaje = e instanceof Error ? e.message.split('\n')[0] : String(e);
    const sinCredenciales = /authentication method|api.?key/i.test(mensaje);
    log(`  revisión visual omitida: ${sinCredenciales ? 'sin credenciales de Claude (ANTHROPIC_API_KEY en .env o `ant auth login`)' : mensaje}`);
    return null;
  }
};

/**
 * Revisa un MP4 ya renderizado y guarda el informe en salida/revision/<base>.json.
 * `extra` son comprobaciones previas que se suman (imágenes, avisos del navegador durante el render).
 */
export const revisarVideo = async (
  archivo: string,
  base: string,
  dirSalida: string,
  esperado: Esperado,
  extra: Comprobacion[] = [],
  log: (m: string) => void = console.log,
): Promise<Informe> => {
  const vertical = esperado.alto > esperado.ancho;
  const comprobaciones = [...extra, ...revisarTecnica(archivo, esperado)];
  let hojas: string[] = [];
  let fotogramas: Fotograma[] = [];
  let costeRevision = 0;
  try {
    hojas = crearHojas(archivo, path.join(dirSalida, 'revision', base), vertical);
    const visual = await revisarVisual(hojas, vertical, log);
    if (visual) {
      fotogramas = visual.fotogramas;
      costeRevision = visual.coste;
      comprobaciones.push({
        id: 'visual',
        estado: peorEstado(fotogramas.map((f) => f.estado)),
        titulo: 'Revisión visual',
        detalle: fotogramas.length ? `${fotogramas.length} fotograma(s) con problemas.` : `${hojas.length} hoja(s) revisadas: nada raro.`,
      });
    } else {
      comprobaciones.push({id: 'visual', estado: 'ok', titulo: 'Revisión visual', detalle: 'Omitida (sin credenciales de Claude o desactivada): revisa las hojas a mano.'});
    }
  } catch (e) {
    comprobaciones.push({id: 'hojas', estado: 'aviso', titulo: 'Hojas de contactos', detalle: e instanceof Error ? e.message : String(e)});
  }
  const informe: Informe = {
    archivo: path.basename(archivo),
    fecha: new Date().toISOString(),
    estado: peorEstado(comprobaciones.map((c) => c.estado)),
    comprobaciones,
    hojas: hojas.map((h) => path.relative(dirSalida, h).split(path.sep).join('/')),
    fotogramas: fotogramas.map((f) => ({...f, hoja: path.relative(dirSalida, f.hoja).split(path.sep).join('/')})),
    costeRevision,
  };
  fs.writeFileSync(path.join(dirSalida, 'revision', `${base}.json`), JSON.stringify(informe, null, 1));
  return informe;
};

/** Resumen de una línea por problema, para la consola. */
export const resumirInforme = (i: Informe) => {
  const marca = {ok: '✓', aviso: '⚠', error: '✗'};
  const problemas = [...i.comprobaciones.filter((c) => c.estado !== 'ok').map((c) => `${marca[c.estado]} ${c.titulo}: ${c.detalle}`), ...i.fotogramas.map((f) => `${marca[f.estado]} ${mmss(f.momento)} ${f.descripcion}`)];
  return `  revisión: ${marca[i.estado]} ${i.estado === 'ok' ? 'todo bien' : `${problemas.length} aviso(s)`}${problemas.map((p) => `\n    ${p}`).join('')}`;
};
