// Qué saldrá de un guion antes de gastar nada: escenas, imágenes (nuevas o en caché), duración estimada,
// coste y nombres de salida. Lo usan render.ts (--estimar y el render) y el servidor de la app.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {Toma} from '../src/animada/guion.ts';
import {estilo} from '../src/estilo.ts';
import type {Canal, Guion, GuionHistoria, GuionReels, GuionResumen} from '../src/esquema.ts';
import {expandirPersonajes, promptClip, promptCompleto, rutaClip} from './imagenes.ts';
import {estimarSegundos, plataformasPara} from './recursos.ts';

export type Orientacion = 'vertical' | 'horizontal';
export type GuionNarrado = GuionHistoria | GuionResumen;

/** Escena con voz antes de resolver imágenes y audio. */
export type EscenaPlana = {
  tipo: 'imagen' | 'portada' | 'capitulo';
  texto: string;
  imagen?: string;
  prompt?: string;
  titulo?: string;
  subtitulo?: string;
  planos?: {desde: string; imagen?: string; prompt?: string; movimiento?: string}[]; // cortes extra dentro de la escena
  movimiento?: string; // modo video: qué se mueve en el clip del primer plano
  ambiente?: 'luciernagas'; // capa sobre la imagen
  tomas?: Toma[]; // modo animada: sin imagen, lo dibuja src/animada/
};

/** Palabra o frase que abre cada corte de una escena después del primer plano: sus planos o, en modo animada, sus tomas. */
export const desdesDe = (e: Pick<EscenaPlana, 'planos' | 'tomas'>): string[] => (e.tomas ? e.tomas.slice(1).map((t) => t.desde ?? '') : (e.planos ?? []).map((p) => p.desde));

/**
 * Imagen de un plano en una orientación: ruta relativa a public/ y, si sale de un prompt, cómo generarla.
 * `escena` (desde 0) y `plano` (0 = el de la escena; 1, 2… los de `planos`, con su `desde`) la ubican.
 * Las tarjetas sin imagen también tienen su entrada, sin `relativa`.
 */
export type ImagenPlan = {
  escena: number;
  plano: number;
  desde?: string;
  relativa?: string;
  generar?: {prompt: string; tamano: {ancho: number; alto: number}; escena: number; etiqueta: string; canal: Canal};
  movimiento?: string; // modo video: base del prompt del clip (su `movimiento` o su prompt, con las fichas expandidas)
};

const escenasHistoria = (g: GuionHistoria): EscenaPlana[] => g.escenas.map((e) => ({tipo: 'imagen', ...e}));

const escenasResumen = (g: GuionResumen): EscenaPlana[] => [
  {tipo: 'portada', texto: g.libro.intro, imagen: g.libro.portada, titulo: g.libro.titulo, subtitulo: g.libro.autor},
  ...g.capitulos.flatMap((c, i): EscenaPlana[] => {
    const etiqueta = `${estilo.tarjetas.etiquetaCapitulo[g.idioma]} ${i + 1}`;
    return [
      {tipo: 'capitulo', texto: `${etiqueta}. ${c.titulo}`, titulo: c.titulo, subtitulo: etiqueta},
      ...c.escenas.map((e): EscenaPlana => ({tipo: 'imagen', ...e})),
    ];
  }),
];

/** Ruta del campo del guion de cada escena de escenasDe, en el mismo orden (para marcarla en la app). */
export const camposDe = (g: GuionNarrado): string[] =>
  g.formato === 'historia'
    ? g.escenas.map((_, i) => `escenas.${i}`)
    : ['libro', ...g.capitulos.flatMap((c, ci) => [`capitulos.${ci}`, ...c.escenas.map((_, i) => `capitulos.${ci}.escenas.${i}`)])];

export const escenasDe = (g: GuionNarrado) => (g.formato === 'historia' ? escenasHistoria(g) : escenasResumen(g));
export const orientacionesDe = (g: GuionNarrado): Orientacion[] => g.orientaciones;

/** Lo que necesita la planificación de imágenes: la carpeta de caché (`id`) y las fichas visuales. */
export type FuenteImagenes = {id: string; canal?: Canal; ambientacion?: string; personajes: Record<string, string>; lugares: Record<string, string>};

/** Un reel planifica sus imágenes como un narrado: cada frase es una escena y sus prompts, sus planos. */
export const fuenteReel = (g: GuionReels): FuenteImagenes => ({...g, id: g.prefijo});
export const escenasReel = (g: GuionReels): EscenaPlana[] =>
  g.items.map((it) => ({tipo: 'imagen', texto: it.texto, prompt: it.prompts[0], planos: it.prompts.slice(1).map((prompt) => ({desde: '', prompt}))}));

/** Fichas de personajes y lugares juntas: las dos se usan con {Nombre} en los prompts. */
export const fichasDe = (g: Pick<FuenteImagenes, 'personajes' | 'lugares'>) => ({...g.lugares, ...g.personajes});

/**
 * Decide la imagen de cada plano de cada escena para una orientación: la dada o una generada desde el prompt,
 * en orden (escena 1 plano 1, escena 1 plano 2…). Las generadas se guardan por id (compartidas entre idiomas)
 * con un hash del prompt final: si cambia el prompt, una ficha o el estilo, se regenera; si no, se reutiliza sin
 * pagar. El primer plano se llama NN_<hash>.jpg (como siempre) y los extra NN-P_<hash>.jpg.
 */
export const planificarImagenes = (dirPublic: string, g: FuenteImagenes, escenas: EscenaPlana[], orientacion: Orientacion): ImagenPlan[] => {
  const tamano = estilo.imagenes[orientacion];
  const uno = (i: number, plano: number, fuente: {imagen?: string; prompt?: string; desde?: string; movimiento?: string}): ImagenPlan => {
    const texto = fuente.movimiento ?? fuente.prompt;
    const base = {escena: i, plano, desde: fuente.desde, movimiento: texto ? expandirPersonajes(texto, fichasDe(g)) : undefined};
    const etiqueta = plano ? `${i + 1}.${plano + 1}` : `${i + 1}`;
    if (fuente.imagen) {
      if (!fs.existsSync(path.join(dirPublic, fuente.imagen))) {
        throw new Error(`No existe la imagen de la escena ${etiqueta}: ${path.join(dirPublic, fuente.imagen)}`);
      }
      return {...base, relativa: fuente.imagen};
    }
    if (!fuente.prompt) return base; // tarjeta de capítulo o portada sin imagen
    const expandido = expandirPersonajes(fuente.prompt, fichasDe(g));
    const prompt = g.ambientacion ? `${expandido.replace(/\.\s*$/, '')}. Setting: ${g.ambientacion}` : expandido;
    const canal = g.canal ?? 'entrelineas';
    const hash = createHash('sha1').update(`${promptCompleto(prompt, canal)}|${tamano.ancho}x${tamano.alto}|${estilo.imagenes.semilla}|${estilo.imagenes.pasos}`).digest('hex').slice(0, 10);
    const nombre = `${String(i + 1).padStart(2, '0')}${plano ? `-${plano + 1}` : ''}_${hash}.jpg`;
    return {...base, relativa: `escenas/${g.id}/${nombre}`, generar: {prompt, tamano, escena: i + 1, etiqueta, canal}};
  };
  return escenas.flatMap((e, i) => [uno(i, 0, e), ...(e.planos ?? []).map((pl, k) => uno(i, k + 1, pl))]);
};

/** Nombre base de cada MP4 (sin el sufijo de plataformas, que depende de la duración real). */
export const nombreBase = (g: Guion, o: Orientacion, item = 0) =>
  g.formato === 'reel'
    ? `${g.prefijo}_${String(item + 1).padStart(2, '0')}`
    : g.formato === 'resumen'
      ? `${g.id}_${g.idioma}_${o}`
      : o === 'horizontal'
        ? `${g.id}_${g.idioma}_horizontal` // el vertical conserva el nombre de siempre
        : `${g.id}_${g.idioma}`;

/** Hojas de contactos que se enviarían a la revisión visual por un video de esa duración. */
export const hojasRevision = (segundos: number) => Math.max(1, Math.ceil(segundos / estilo.revision.visual.segundosPorFotograma / 12));

export type Plan = {
  videos: {nombre: string; orientacion: Orientacion}[];
  escenas: number;
  segundos: number; // estimados (en reels, la duración fija de cada uno)
  imagenes: {orientacion: Orientacion; total: number; nuevas: number; enCache: number}[];
  costeImagenes: number; // USD en fal si todas salen de fal
  // modo video: clips (uno por imagen), los que ya están en caché y el coste mínimo de los nuevos (todos del
  // clip más corto: la duración real sale de la voz, y un plano largo cuesta el doble)
  clips?: {total: number; enCache: number; costeMinimo: number};
  costeRevision: number; // USD de la revisión visual (si está activada y hay credenciales)
  plataformas: Partial<Record<Orientacion, string>>;
  miniaturas: Record<string, string>; // campo de la escena → imagen ya generada o dada (primera orientación), relativa a public/
};

/**
 * Clips del modo video: uno por imagen. Uno está en caché si su imagen ya existe y hay clip de alguna duración
 * (la que toque se sabe al medir la voz). Sin la imagen aún no se puede saber: cuenta como nuevo.
 */
const clipsDe = (dirPublic: string, id: string, canal: Canal, planes: ImagenPlan[]): NonNullable<Plan['clips']> => {
  const conImagen = planes.filter((p) => p.relativa);
  const enCache = conImagen.filter(
    (p) =>
      fs.existsSync(path.join(dirPublic, p.relativa!)) &&
      estilo.clips.duraciones.some((d) => fs.existsSync(path.join(dirPublic, rutaClip(dirPublic, id, {...p, relativa: p.relativa!}, promptClip(p.movimiento, canal), d)))),
  ).length;
  const costeMinimo = (conImagen.length - enCache) * estilo.clips.duraciones[0] * estilo.clips.costoPorSegundo;
  return {total: conImagen.length, enCache, costeMinimo};
};

const sumarClips = (lista: NonNullable<Plan['clips']>[]) =>
  lista.reduce((s, c) => ({total: s.total + c.total, enCache: s.enCache + c.enCache, costeMinimo: s.costeMinimo + c.costeMinimo}), {total: 0, enCache: 0, costeMinimo: 0});

/** Resume lo que saldrá del guion y lo que costaría, sin generar nada. Lanza si falta una imagen dada o un personaje. */
export const planificar = (dirPublic: string, g: Guion): Plan => {
  const {visual} = estilo.revision;
  if (g.formato === 'reel') {
    const segundos = g.duracion;
    const planes = planificarImagenes(dirPublic, fuenteReel(g), escenasReel(g), 'vertical');
    const generadas = planes.filter((p) => p.generar);
    const nuevas = generadas.filter((p) => !fs.existsSync(path.join(dirPublic, p.relativa!))).length;
    return {
      videos: g.items.map((_, i) => ({nombre: nombreBase(g, 'vertical', i), orientacion: 'vertical'})),
      escenas: g.items.length,
      segundos,
      imagenes: [{orientacion: 'vertical', total: generadas.length, nuevas, enCache: generadas.length - nuevas}],
      costeImagenes: nuevas * estilo.imagenes.costoFalPorImagen,
      clips: g.animacion === 'video' ? clipsDe(dirPublic, g.prefijo, g.canal, planes) : undefined,
      costeRevision: visual.activada ? g.items.length * hojasRevision(segundos) * visual.costoPorHoja : 0,
      plataformas: {vertical: plataformasPara('vertical', segundos)},
      miniaturas: {},
    };
  }
  const escenas = escenasDe(g);
  const orientaciones = orientacionesDe(g);
  const segundos = estimarSegundos(escenas.map((e) => e.texto), g.idioma);
  const imagenes = orientaciones.map((o) => {
    const generadas = planificarImagenes(dirPublic, g, escenas, o).filter((p) => p.generar);
    const nuevas = generadas.filter((p) => !fs.existsSync(path.join(dirPublic, p.relativa!))).length;
    return {orientacion: o, total: generadas.length, nuevas, enCache: generadas.length - nuevas};
  });
  const nuevas = imagenes.reduce((s, i) => s + i.nuevas, 0);
  const campos = camposDe(g);
  const miniaturas = Object.fromEntries(
    planificarImagenes(dirPublic, g, escenas, orientaciones[0]).flatMap((p) =>
      p.plano === 0 && p.relativa && fs.existsSync(path.join(dirPublic, p.relativa)) ? [[campos[p.escena], p.relativa]] : [],
    ),
  );
  return {
    videos: orientaciones.map((o) => ({nombre: nombreBase(g, o), orientacion: o})),
    escenas: escenas.length,
    segundos,
    imagenes,
    costeImagenes: nuevas * estilo.imagenes.costoFalPorImagen,
    // solo las imágenes de escena: portada y tarjetas no se animan
    clips:
      g.animacion === 'video'
        ? sumarClips(orientaciones.map((o) => clipsDe(dirPublic, g.id, g.canal, planificarImagenes(dirPublic, g, escenas, o).filter((p) => escenas[p.escena].tipo === 'imagen'))))
        : undefined,
    costeRevision: visual.activada ? orientaciones.length * hojasRevision(segundos) * visual.costoPorHoja : 0,
    plataformas: Object.fromEntries(orientaciones.map((o) => [o, plataformasPara(o, segundos)])),
    miniaturas,
  };
};
