// Esquemas de los guiones. Claude solo escribe JSON que cumpla estos esquemas:
// si no valida, no se renderiza.
import {z} from 'zod';
import type {Caption} from '@remotion/captions';
import {acciones, decorados, encuadres, lugares as escenarios, personajes as actores, reglas, seDesplaza} from './animada/guion.ts';
import {marcas, marcasDe, type Marca} from './animada/mapa.ts';
import {sonidos} from './animada/sonidos.ts';
import {estilo} from './estilo.ts';

const slug = z.string().regex(/^[a-z0-9-]+$/, 'solo minúsculas, números y -');
const personajes = z.record(z.string(), z.string().trim().min(1)).default({});
// Fichas de lugar, igual que los personajes: {Taller} en un prompt se sustituye por su descripción fija.
const lugares = z.record(z.string(), z.string().trim().min(1)).default({});
const orientacion = z.enum(['vertical', 'horizontal']);
// Época, lugar y paleta del mundo, en inglés: se añade a todos los prompts del video para que sea homogéneo.
const ambientacion = z.string().trim().min(1).optional();
// Segundos deseados: el render estima la duración por palabras y avisa si se desvía (no bloquea).
const duracionObjetivo = z.number().positive().optional();
// Movimiento de las imágenes: 'zoom' (acercamiento lento), 'parallax' (2.5D con profundidad) o 'video' (cada
// imagen se anima con IA en fal: estilo.clips).
const animacion = z.enum(['zoom', 'parallax', 'video']);
// Solo historias: 'animada' dibuja personajes y escenario en 3D (src/animada/) según las `tomas` de cada escena, sin imágenes.
const animacionHistoria = z.enum([...animacion.options, 'animada']);
const marca = z.enum(Object.keys(marcas) as [Marca, ...Marca[]]);

/** Lo que hace un personaje en una toma (src/animada/guion.ts). */
const accionToma = z
  .object({
    quien: z.enum(actores),
    hace: z.enum(acciones),
    en: marca,
    hasta: marca.optional(),
    mira: z.enum(actores).optional(),
    sigue: z.boolean().optional(),
    aCompas: z.boolean().optional(),
  })
  .superRefine((a, ctx) => {
    const {sabe} = reglas[a.quien];
    if (!sabe.includes(a.hace)) ctx.addIssue({code: 'custom', message: `${a.quien} no sabe "${a.hace}"; puede: ${sabe.join(', ')}`});
  })
  .refine((a) => !(seDesplaza as readonly string[]).includes(a.hace) || a.hasta, `${seDesplaza.join(', ')} necesitan "hasta"`)
  .refine((a) => !a.hasta || [...seDesplaza, 'animarse'].includes(a.hace), `"hasta" solo va con ${seDesplaza.join(', ')} o animarse`)
  .refine((a) => !a.aCompas || ['caminar', 'plantar'].includes(a.hace), '"aCompas" solo va con "caminar" o "plantar"');

/** Tomas de una escena animada: la primera desde el inicio y cada una de las demás al decir la voz su `desde`. */
const tomas = z
  .array(
    z
      .object({desde: z.string().trim().min(1).optional(), lugar: z.enum(escenarios).optional(), plano: z.enum(encuadres), enfoca: z.union([z.enum([...actores, 'todos', 'arroyo']), z.array(z.enum(actores)).min(1)]), acciones: z.array(accionToma).min(1)})
      .refine((t) => {
        const decorado = decorados[t.lugar ?? 'bosque'];
        return t.acciones.every((a) => reglas[a.quien].en.includes(decorado) && [a.en, a.hasta ?? a.en].every((m) => m in marcasDe[decorado]));
      }, 'personajes y marcas tienen que ser del "lugar" de la toma (sin "lugar", el bosque)')
      .refine((t) => new Set(t.acciones.map((a) => a.quien)).size === t.acciones.length, 'cada personaje hace una sola acción por toma')
      .refine((t) => ['todos', 'arroyo'].includes(String(t.enfoca)) || [t.enfoca].flat().every((q) => t.acciones.some((a) => a.quien === q)), '"enfoca" tiene que ser un personaje de la toma')
      .refine((t) => t.acciones.every((a) => a.hace !== 'acompanar' || t.acciones.some((o) => o.quien === a.mira && o.hasta)), '"acompanar" necesita en "mira" a quien camina en esa toma')
      .refine((t) => t.acciones.every((a) => !a.mira || (a.mira !== a.quien && t.acciones.some((o) => o.quien === a.mira))), '"mira" tiene que ser otro personaje de la toma'),
  )
  .min(1)
  .refine((ts) => ts.every((t, i) => (i === 0) !== Boolean(t.desde)), 'la primera toma va sin "desde" y todas las demás lo necesitan')
  .optional();
// Modo video: qué se mueve en el clip de un plano (en inglés: acción y cámara). Sin él, se usa su prompt de imagen.
const movimiento = z.string().trim().min(1).optional();
// Clip de video de una imagen (relativo a public/) y su velocidad: < 1 si el plano dura más que el clip.
const clip = {video: z.string().optional(), ritmo: z.number().positive().optional()};
// Capa de ambiente sobre la imagen de una escena (estilo.narrado.ambiente).
const ambiente = z.enum(['luciernagas']).optional();
// Canal al que pertenece el video: su logo, voz, estilo de imagen y cuenta de YouTube (estilo.canales).
export type Canal = keyof typeof estilo.canales;
const canal = z.enum(Object.keys(estilo.canales) as [Canal, ...Canal[]]).default('entrelineas');

/** Props de la composición Reel (un video): las imágenes se reparten la duración a partes iguales. */
export const esquemaReel = z.object({
  texto: z.string().trim().min(1),
  imagenes: z.array(z.object({imagen: z.string().min(1), profundidad: z.string().optional(), ...clip})).min(1),
  musica: z.string().min(1),
  duracion: z.number().positive(), // segundos
  animacion: animacion.default('zoom'),
  canal,
});
export type PropsReel = z.infer<typeof esquemaReel>;

/** Guion de un lote de reels de frase: un MP4 por item, con imágenes generadas que evocan la frase. */
export const esquemaGuionReels = z.object({
  formato: z.literal('reel'),
  idioma: z.enum(['es', 'en']),
  canal,
  prefijo: z.string().regex(/^[\w-]+$/, 'solo letras, números, _ o -'), // también la carpeta de caché de sus imágenes
  musica: z.string().min(1).default(estilo.reel.musica),
  duracion: z.number().positive().default(estilo.reel.duracion),
  animacion: animacion.default(estilo.reel.animacion),
  ambientacion,
  personajes, // {Nombre} en un prompt se sustituye por su descripción visual fija
  lugares,
  items: z
    .array(
      z.object({
        texto: z.string().trim().min(1),
        // una imagen por prompt, en orden, con corte seco a partes iguales de la duración
        prompts: z.array(z.string().trim().min(1)).min(1).max(4),
        musica: z.string().min(1).optional(),
      }),
    )
    .min(1),
});
export type GuionReels = z.infer<typeof esquemaGuionReels>;

/** Plano extra de una escena: empieza cuando la voz dice `desde` (palabra o frase del texto de la escena). */
const planoGuion = z
  .object({
    desde: z.string().trim().min(1),
    imagen: z.string().min(1).optional(),
    prompt: z.string().trim().min(1).optional(),
    movimiento,
  })
  .refine((p) => p.imagen || p.prompt, 'cada plano necesita "imagen" o "prompt"');

/**
 * Escena con voz: usa `imagen` (ruta relativa a video/public/) o la genera desde `prompt`. Es el primer plano;
 * `planos` añade cortes dentro de la escena, cada uno al decir su `desde`.
 */
const escenaGuion = z
  .object({
    texto: z.string().trim().min(1), // lo que dice la voz (y los subtítulos)
    imagen: z.string().min(1).optional(),
    prompt: z.string().trim().min(1).optional(), // solo el contenido; el estilo lo añade estilo.imagenes
    planos: z.array(planoGuion).optional(),
    movimiento,
    ambiente, // p. ej. "luciernagas": puntos de luz flotando sobre toda la escena
    tomas, // "animacion": "animada": en lugar de imagen, qué hacen los personajes 3D
  })
  .refine((e) => e.imagen || e.prompt || e.tomas, 'cada escena necesita "imagen" o "prompt" (o "tomas" con "animacion": "animada")');

/** Guion de una historia narrada: una escena = un párrafo de voz + una imagen. */
export const esquemaGuionHistoria = z.object({
  formato: z.literal('historia'),
  idioma: z.enum(['es', 'en']),
  canal,
  id: slug, // salida/<id>_<idioma>.mp4 (y <id>_<idioma>_horizontal.mp4); las imágenes generadas se comparten entre idiomas
  orientaciones: z.array(orientacion).min(1).default(['vertical']),
  musica: z.string().min(1).default(estilo.narrado.musica),
  animacion: animacionHistoria.default(estilo.narrado.animacion),
  duracionObjetivo,
  ambientacion,
  personajes, // {Nombre} en un prompt se sustituye por su descripción visual fija
  lugares,
  escenas: z.array(escenaGuion).min(1),
});
export type GuionHistoria = z.infer<typeof esquemaGuionHistoria>;

/** Guion de un resumen de libro: portada + capítulos con sus escenas. */
export const esquemaGuionResumen = z.object({
  formato: z.literal('resumen'),
  idioma: z.enum(['es', 'en']),
  canal,
  id: slug, // salida/<id>_<idioma>_<orientacion>.mp4
  orientaciones: z.array(orientacion).min(1).default(['vertical']),
  musica: z.string().min(1).default(estilo.narrado.musica),
  animacion: animacion.default(estilo.narrado.animacion),
  duracionObjetivo,
  ambientacion,
  personajes, // {Nombre} en un prompt se sustituye por su descripción visual fija
  lugares,
  libro: z.object({
    titulo: z.string().trim().min(1),
    autor: z.string().trim().min(1),
    portada: z.string().min(1).optional(), // imagen de la portada, relativa a video/public/
    intro: z.string().trim().min(1), // lo que dice la voz sobre la portada
  }),
  capitulos: z
    .array(z.object({titulo: z.string().trim().min(1), escenas: z.array(escenaGuion).min(1)}))
    .min(1),
});
export type GuionResumen = z.infer<typeof esquemaGuionResumen>;

export const esquemaGuion = z.discriminatedUnion('formato', [
  esquemaGuionReels,
  esquemaGuionHistoria,
  esquemaGuionResumen,
]);
export type Guion = z.infer<typeof esquemaGuion>;

/** Props de las composiciones narradas (Narrado y NarradoHorizontal). `cargado` lo rellena calculateMetadata. */
export const esquemaNarrado = z.object({
  musica: z.array(z.string().min(1)).min(1), // pistas que se encadenan en orden, en ciclo
  animacion: animacionHistoria.default('zoom'),
  canal,
  sonidos: z.partialRecord(z.enum(sonidos), z.array(z.string())).optional(), // modo animada: archivos de cada sonido
  escenas: z
    .array(
      z.object({
        tipo: z.enum(['imagen', 'portada', 'capitulo']),
        imagen: z.string().optional(), // obligatoria en tipo imagen, salvo con `tomas`
        tomas, // modo animada
        profundidad: z.string().optional(), // mapa de profundidad (parallax); sin él, cámara sin capas
        ...clip, // modo video; sin clip, la imagen con zoom
        // planos extra: cada uno empieza al decir la voz su `desde`
        planos: z.array(z.object({imagen: z.string(), profundidad: z.string().optional(), desde: z.string(), ...clip})).optional(),
        titulo: z.string().optional(), // portada y capítulo
        subtitulo: z.string().optional(), // autor o "Capítulo N"
        sfx: z.string().optional(), // efecto de transición al empezar la escena
        ambiente,
        audio: z.string(),
        subtitulos: z.string(),
      }),
    )
    .min(1),
  cargado: z.array(z.object({frames: z.number(), subtitulos: z.array(z.custom<Caption>())})).optional(),
  musicaFrames: z.array(z.number()).optional(), // duración de cada pista; la rellena calculateMetadata
});
export type PropsNarrado = z.infer<typeof esquemaNarrado>;
export type EscenaNarrada = PropsNarrado['escenas'][number];
