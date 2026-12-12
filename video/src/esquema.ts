// Esquemas de los guiones. Claude solo escribe JSON que cumpla estos esquemas:
// si no valida, no se renderiza.
import {z} from 'zod';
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
