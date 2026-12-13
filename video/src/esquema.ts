// Esquemas de los guiones. Claude solo escribe JSON que cumpla estos esquemas:
// si no valida, no se renderiza.
import {z} from 'zod';
import type {Caption} from '@remotion/captions';
import {estilo} from './estilo.ts';

/** Props de la composición Reel (un video). */
export const esquemaReel = z.object({
  texto: z.string().trim().min(1),
  fondo: z.string().min(1),
  musica: z.string().min(1),
  duracionMax: z.number().positive(),
});
export type PropsReel = z.infer<typeof esquemaReel>;

/** Guion de un lote de reels de frase: un MP4 por item. */
export const esquemaGuionReels = z.object({
  formato: z.literal('reel'),
  idioma: z.enum(['es', 'en']),
  prefijo: z.string().regex(/^[\w-]+$/, 'solo letras, números, _ o -'),
  fondo: z.string().min(1).default(estilo.reel.fondo),
  musica: z.string().min(1).default(estilo.reel.musica),
  duracionMax: z.number().positive().default(estilo.reel.duracionMax),
  items: z.array(z.object({texto: z.string().trim().min(1)})).min(1),
});
export type GuionReels = z.infer<typeof esquemaGuionReels>;

const slug = z.string().regex(/^[a-z0-9-]+$/, 'solo minúsculas, números y -');

/** Guion de una historia narrada: una escena = un párrafo de voz + una imagen. */
export const esquemaGuionHistoria = z.object({
  formato: z.literal('historia'),
  idioma: z.enum(['es', 'en']),
  id: slug, // nombre de salida: salida/<id>_<idioma>.mp4
  musica: z.string().min(1).default(estilo.historia.musica),
  escenas: z
    .array(
      z.object({
        texto: z.string().trim().min(1), // lo que dice la voz (y los subtítulos)
        imagen: z.string().min(1), // ruta relativa a video/public/
      }),
    )
    .min(1),
});
export type GuionHistoria = z.infer<typeof esquemaGuionHistoria>;

export const esquemaGuion = z.discriminatedUnion('formato', [esquemaGuionReels, esquemaGuionHistoria]);

/** Props de la composición Historia. `cargado` lo rellena calculateMetadata. */
export const esquemaHistoria = z.object({
  musica: z.string().min(1),
  escenas: z.array(z.object({imagen: z.string(), audio: z.string(), subtitulos: z.string()})).min(1),
  cargado: z.array(z.object({frames: z.number(), subtitulos: z.array(z.custom<Caption>())})).optional(),
});
export type PropsHistoria = z.infer<typeof esquemaHistoria>;
