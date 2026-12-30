// Vocabulario del modo animada: lo que un guion puede pedir en sus "tomas". Listas cerradas: lo que no esté aquí no
// valida. Sin three.js, para que el esquema y los scripts lo lean sin cargar el 3D.
import type {Caption} from '@remotion/captions';
import {estilo} from '../estilo.ts';
import {cortesDe} from '../planos.ts';
import type {Marca} from './mapa.ts';

export const personajes = ['Zorrito', 'Lumi', 'Bufanda', 'Semilla', 'Zenon', 'Barco', 'Barca', 'Restos', 'Jovenes', 'Liberado', 'Prisioneros', 'Sombras', 'Diogenes', 'Alejandro', 'Tinaja'] as const; // Bufanda: la de Zorrito; si está en una toma, él no la lleva puesta. Sombras: las de la pared de la caverna
export type NombrePersonaje = (typeof personajes)[number];
export type DelBosque = 'Zorrito' | 'Lumi' | 'Bufanda' | 'Semilla';
export type EnSilueta = Exclude<NombrePersonaje, DelBosque>; // los de Entre Líneas

export const acciones = ['quieto', 'caminar', 'volar', 'acompanar', 'hablar', 'asustarse', 'animarse', 'alcanzar', 'respirar', 'alegrarse', 'flotar', 'navegar', 'aferrarse', 'contemplar', 'abatirse', 'sentarse', 'volverse', 'leer', 'despertar', 'escuchar', 'levantarse', 'deslumbrarse', 'reir', 'pasar', 'plantar', 'escarbar', 'esperar', 'preguntar', 'dormir', 'removerse', 'brotar', 'florecer'] as const;
export const encuadres = ['general', 'medio', 'primerPlano', 'detalle', 'aereo'] as const;
export type Encuadre = (typeof encuadres)[number];

/**
 * Dónde pasa una toma y qué decorado usa: el bosque de Lumi (por defecto) o los de Entre Líneas, en siluetas a
 * contraluz. Un mismo decorado cambia de luz con el lugar (estilo.narrado.animada.contraluz).
 */
export const decorados = {
  bosque: 'bosque', bosqueNoche: 'bosque',
  tormenta: 'mar', gris: 'mar', dia: 'mar', amanecer: 'mar',
  puerto: 'puerto',
  camino: 'camino', caminoAlba: 'camino',
  porticoFrio: 'portico', portico: 'portico',
  plaza: 'plaza',
  libreria: 'libreria',
  caverna: 'caverna', salida: 'caverna', // la misma cueva: con la luz del fuego y con la del día que entra por la boca
} as const;
export type Lugar = keyof typeof decorados;
export type LugarSilueta = Exclude<Lugar, 'bosque' | 'bosqueNoche'>;
export const enBosque = (lugar?: Lugar): lugar is 'bosque' | 'bosqueNoche' | undefined => decorados[lugar ?? 'bosque'] === 'bosque';
export type Decorado = (typeof decorados)[Lugar];
export const lugares = Object.keys(decorados) as [Lugar, ...Lugar[]];

const gestos = ['quieto', 'hablar', 'asustarse', 'animarse', 'alcanzar', 'respirar', 'alegrarse'] as const;
/** Qué sabe hacer cada personaje y en qué decorados puede estar. */
export const reglas: Record<NombrePersonaje, {en: readonly Decorado[]; sabe: readonly (typeof acciones)[number][]}> = {
  Zorrito: {en: ['bosque'], sabe: ['caminar', ...gestos, 'plantar', 'escarbar', 'esperar', 'preguntar', 'dormir']},
  Lumi: {en: ['bosque'], sabe: ['volar', 'acompanar', ...gestos]},
  Bufanda: {en: ['bosque'], sabe: ['quieto', 'volar']},
  Semilla: {en: ['bosque'], sabe: ['quieto', 'removerse', 'brotar', 'florecer']},
  Zenon: {en: ['mar', 'puerto', 'camino', 'portico', 'libreria'], sabe: ['aferrarse', 'contemplar', 'caminar', 'abatirse', 'sentarse', 'volverse', 'leer', 'despertar', 'hablar']}, // en el mar, si hay un barco en la toma va de pie en él
  Barco: {en: ['mar'], sabe: ['flotar']},
  Barca: {en: ['mar', 'puerto'], sabe: ['flotar', 'navegar']},
  Restos: {en: ['mar'], sabe: ['flotar']},
  Jovenes: {en: ['portico'], sabe: ['escuchar']},
  Liberado: {en: ['caverna', 'camino'], sabe: ['sentarse', 'levantarse', 'caminar', 'deslumbrarse', 'hablar', 'contemplar']},
  Prisioneros: {en: ['caverna'], sabe: ['sentarse', 'reir']},
  Sombras: {en: ['caverna'], sabe: ['pasar', 'quieto']}, // quieto: una sola, la de quien está delante de la pared
  Diogenes: {en: ['plaza'], sabe: ['sentarse', 'hablar', 'contemplar', 'volverse']},
  Alejandro: {en: ['plaza', 'camino'], sabe: ['caminar', 'contemplar']},
  Tinaja: {en: ['plaza'], sabe: ['quieto']},
};
/** Acciones que van de `en` a `hasta` (con "animarse" es opcional). */
export const seDesplaza = ['caminar', 'volar', 'acompanar', 'navegar'] as const;

/** Lo que hace un personaje en una toma: empieza en la marca `en` y, si se desplaza, acaba en `hasta`. */
export type Accion = {
  quien: NombrePersonaje;
  hace: (typeof acciones)[number];
  en: Marca;
  hasta?: Marca;
  mira?: NombrePersonaje; // a quién mira
  sigue?: boolean; // ya venía haciéndolo en la toma anterior: sin repetir el arranque
  aCompas?: boolean; // al caminar, un paso por cada palabra que dice la voz; al plantar, una palmada
};

/** Una toma dura desde que la voz dice `desde` (la primera, desde el inicio) hasta la siguiente. */
export type Toma = {desde?: string; lugar?: Lugar; plano: Encuadre; enfoca: NombrePersonaje | NombrePersonaje[] | 'todos' | 'arroyo'; acciones: Accion[]};

/** Fotogramas de la escena en que empieza cada toma, con el final de la última: siempre una más que tomas. */
export const cortesTomas = (tomas: Toma[], subtitulos: Caption[], fps: number, frames: number) => [
  0,
  ...cortesDe(tomas.slice(1).map((t) => t.desde ?? ''), subtitulos, fps, frames, estilo.narrado.planos.adelantoMs),
  frames,
];

/** Segundo de la toma (de `desde` a `hasta`, en fotogramas) en que acaba cada palabra que se dice en ella. */
export const palabrasEn = (subtitulos: Caption[], desde: number, hasta: number, fps: number) =>
  subtitulos.map((s) => (s.endMs / 1000) * fps).filter((f) => f >= desde && f < hasta).map((f) => (f - desde) / fps);
