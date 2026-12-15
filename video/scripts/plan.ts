// Qué saldrá de un guion antes de gastar nada: escenas, imágenes (nuevas o en caché), duración estimada,
// coste y nombres de salida. Lo usan render.ts (--estimar y el render) y el servidor de la app.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {estilo} from '../src/estilo.ts';
import type {Guion, GuionHistoria, GuionResumen} from '../src/esquema.ts';
import {expandirPersonajes, promptCompleto} from './imagenes.ts';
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
};

/** Imagen de una escena en una orientación: ruta relativa a public/ y, si sale de un prompt, cómo generarla. */
export type ImagenPlan = {relativa?: string; generar?: {prompt: string; tamano: {ancho: number; alto: number}; escena: number}};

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

/**
 * Decide la imagen de cada escena para una orientación: la dada o una generada desde el prompt.
 * Las generadas se guardan por id (compartidas entre idiomas) con un hash del prompt final:
 * si cambia el prompt, el personaje o el estilo, se regenera; si no, se reutiliza sin pagar.
 */
export const planificarImagenes = (dirPublic: string, g: GuionNarrado, escenas: EscenaPlana[], orientacion: Orientacion): ImagenPlan[] => {
  const tamano = estilo.imagenes[orientacion];
  return escenas.map((e, i): ImagenPlan => {
    if (e.imagen) {
      if (!fs.existsSync(path.join(dirPublic, e.imagen))) {
        throw new Error(`No existe la imagen de la escena ${i + 1}: ${path.join(dirPublic, e.imagen)}`);
      }
      return {relativa: e.imagen};
    }
    if (!e.prompt) return {}; // tarjeta de capítulo o portada sin imagen
    const expandido = expandirPersonajes(e.prompt, g.personajes);
    const prompt = g.ambientacion ? `${expandido.replace(/\.\s*$/, '')}. Setting: ${g.ambientacion}` : expandido;
    const hash = createHash('sha1').update(`${promptCompleto(prompt)}|${tamano.ancho}x${tamano.alto}|${estilo.imagenes.semilla}|${estilo.imagenes.pasos}`).digest('hex').slice(0, 10);
    return {relativa: `escenas/${g.id}/${String(i + 1).padStart(2, '0')}_${hash}.jpg`, generar: {prompt, tamano, escena: i + 1}};
  });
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
  segundos: number; // estimados (en reels, el máximo: la duración real la marca el fondo)
  imagenes: {orientacion: Orientacion; total: number; nuevas: number; enCache: number}[];
  costeImagenes: number; // USD en fal si todas salen de fal
  costeRevision: number; // USD de la revisión visual (si está activada y hay credenciales)
  plataformas: Partial<Record<Orientacion, string>>;
  miniaturas: Record<string, string>; // campo de la escena → imagen ya generada o dada (primera orientación), relativa a public/
};

/** Resume lo que saldrá del guion y lo que costaría, sin generar nada. Lanza si falta una imagen dada o un personaje. */
export const planificar = (dirPublic: string, g: Guion): Plan => {
  const {visual} = estilo.revision;
  if (g.formato === 'reel') {
    const segundos = g.duracionMax;
    return {
      videos: g.items.map((_, i) => ({nombre: nombreBase(g, 'vertical', i), orientacion: 'vertical'})),
      escenas: g.items.length,
      segundos,
      imagenes: [],
      costeImagenes: 0,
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
    planificarImagenes(dirPublic, g, escenas, orientaciones[0]).flatMap((p, i) =>
      p.relativa && fs.existsSync(path.join(dirPublic, p.relativa)) ? [[campos[i], p.relativa]] : [],
    ),
  );
  return {
    videos: orientaciones.map((o) => ({nombre: nombreBase(g, o), orientacion: o})),
    escenas: escenas.length,
    segundos,
    imagenes,
    costeImagenes: nuevas * estilo.imagenes.costoFalPorImagen,
    costeRevision: visual.activada ? orientaciones.length * hojasRevision(segundos) * visual.costoPorHoja : 0,
    plataformas: Object.fromEntries(orientaciones.map((o) => [o, plataformasPara(o, segundos)])),
    miniaturas,
  };
};
