// El lugar en números: dónde está cada marca y a qué altura queda el suelo. Lo leen el escenario (bosque.ts),
// las poses y la cámara, así nadie coloca un pie o un árbol a ojo. Unidades: metros; Zorrito mide ~1.
// Ejes: x a la derecha, y arriba, z hacia la cámara. El arroyo cruza en x y el puente lo salva en z.

import type {Decorado} from './guion.ts';

export type Punto = [number, number, number];

/** Sitios de Entre Líneas (metros reales: Zenón mide 1,75). La luz llega siempre del fondo, −z. */
const mar = {altaMar: {x: 0, z: 0, vuelo: 0}, haciaElSol: {x: -9.5, z: -26, vuelo: 0}} as const;
const puerto = {muelle: {x: -0.12, z: -1, vuelo: 0}, bordeMuelle: {x: -0.5, z: -2.2, vuelo: 0}, amarre: {x: 1.5, z: -5.2, vuelo: 0}} as const;
const camino = {pieCuesta: {x: 0.1, z: 2.2, vuelo: 0}, cuesta: {x: 0.35, z: -4.6, vuelo: 0}} as const;
const portico = {escalon: {x: -0.2, z: 0.2, vuelo: 0}, columnata: {x: 0.05, z: -0.55, vuelo: 0}, plaza: {x: 0, z: 2.3, vuelo: 0}} as const;
/** Diógenes, en la boca de su tinaja; Alejandro se le pone entre él y el sol, y luego se aparta. */
const plaza = {tinaja: {x: 0.74, z: -0.36, vuelo: 0}, juntoATinaja: {x: 0, z: 0.1, vuelo: 0}, llegada: {x: -3.6, z: -1.9, vuelo: 0}, anteTinaja: {x: -0.3, z: -1.25, vuelo: 0}, aparte: {x: -1.55, z: -1.5, vuelo: 0}} as const;
/** La cueva: la pared encendida al fondo, los presos sentados delante y, a la derecha, la cuesta que sube a la boca. */
const caverna = {pared: {x: 0, z: -6, vuelo: 0}, fila: {x: 0, z: -1.6, vuelo: 0}, frente: {x: 0.15, z: -3.6, vuelo: 0}, subida: {x: 3.5, z: -0.6, vuelo: 0}, boca: {x: 4.5, z: -5.4, vuelo: 0}, entreDos: {x: 2.1, z: -2.2, vuelo: 0}} as const;
const libreria = {umbral: {x: 0.55, z: -4, vuelo: 0}, entrada: {x: 0.3, z: -1.4, vuelo: 0}, mesa: {x: 0.2, z: -0.45, vuelo: 0}} as const;

/** Sitios con nombre para el guion: [x, z] en el suelo y `vuelo`, la altura a la que se queda quien vuela. */
const bosque = {
  sendero: {x: -0.5, z: -3.7, vuelo: 1.0},
  entradaPuente: {x: 0, z: -1.62, vuelo: 0.95},
  puente: {x: 0, z: -0.95, vuelo: 0.95},
  juntoAlPuente: {x: 0.62, z: -1.45, vuelo: 0.95},
  cielo: {x: 1.7, z: -2.6, vuelo: 2.3},
  flores: {x: 0.2, z: 1.9, vuelo: 0.95},
  mitadPuente: {x: 0, z: 0.62, vuelo: 0.95},
  sobrePuente: {x: 0.62, z: 0.3, vuelo: 0.95},
  juntoAFlores: {x: 0.85, z: 1.95, vuelo: 0.95},
  // para la bufanda: puesta al cuello en la entrada del puente, cayendo y posada sobre las flores
  cuello: {x: 0, z: -1.5, vuelo: 0.6},
  sobreFlores: {x: 0.8, z: 1.7, vuelo: 1.05},
  entreFlores: {x: 0.9, z: 1.78, vuelo: 0.4},
  // donde Zorrito planta su semilla: tierra sin flores, a la orilla del prado
  semilla: {x: 0.42, z: 2.55, vuelo: 0},
  juntoASemilla: {x: 0.03, z: 2.47, vuelo: 0.95},
  sobreElPrado: {x: 1.2, z: 1.2, vuelo: 1.9}, // de donde baja Lumi
  sobreSemilla: {x: 0.82, z: 2.3, vuelo: 0.95},
  juntoALaFlor: {x: 1.02, z: 2.75, vuelo: 0.72}, // ya crecida, sin que la tape ni le dé sombra
} as const;
export const marcas = {...bosque, ...mar, ...puerto, ...camino, ...portico, ...libreria, ...caverna, ...plaza} as const;
export type Marca = keyof typeof marcas;
/** Las marcas de cada decorado: una toma solo puede usar las del suyo. */
export const marcasDe: Record<Decorado, object> = {bosque, mar, puerto, camino, portico, libreria, caverna, plaza};

export const puente = {largo: 1.32, ancho: 0.44, alto: 0.14}; // medio largo (z), medio ancho (x) y lo que sube en el centro
export const arroyo = {medio: 0.82, agua: -0.2, fondo: -0.42};

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Centro del arroyo (z) en cada x: serpentea un poco. */
export const cauce = (x: number) => 0.32 * Math.sin(x * 0.75) - 0.02 * x * x;

/** Altura del terreno, sin contar el puente. */
export const terreno = (x: number, z: number) => {
  const d = Math.abs(z - cauce(x));
  const orilla = suave(arroyo.medio - 0.2, arroyo.medio + 0.22, d);
  // lejos del camino el prado ondula y sube hacia el fondo; cerca de las marcas es llano
  const lejos = suave(1.4, 4.5, Math.hypot(x, z + 1.6));
  const ondas = 0.16 * Math.sin(x * 0.9 + 1.3) * Math.cos(z * 0.7) + 0.9 * suave(-4, -13, z);
  return arroyo.fondo * (1 - orilla) + lejos * ondas * orilla;
};

export const enPuente = (x: number, z: number) => Math.abs(x) <= puente.ancho && Math.abs(z) <= puente.largo;

/** Altura de lo que se pisa: el tablero del puente si se está encima y, si no, el terreno. */
export const suelo = (x: number, z: number) =>
  enPuente(x, z)
    ? 0.1 + puente.alto * Math.cos((z / puente.largo) * (Math.PI / 2))
    : terreno(x, z);

// --- Entre Líneas: suelos en metros -----------------------------------------------------------------------------------

/** Centro del camino (x) en cada z: serpentea cuesta arriba. */
export const senda = (z: number) => 0.55 * Math.sin(z * 0.21 + 0.6) - 0.25;
export const ESCALON = {alto: 0.4, fondo: 0.5}; // del pórtico: tres, bajando hacia la cámara desde z = 0
/** La pared donde se ven las sombras (centro y tamaño de la parte encendida) y la boca de la cueva, en el mismo plano. */
export const PARED = {x: 0, y: 2.1, z: -6, ancho: 7.6, alto: 4.6};
export const BOCA = {x: 4.6, y: 3.15, ancho: 1.15, alto: 1.75, suelo: 1.6};
export const MUELLE = 0.95; // altura sobre el agua; su borde es x = 0

/** Altura de lo que se pisa en cada decorado sin olas. */
export const pisoDe: Record<Exclude<Decorado, 'bosque' | 'mar'>, (x: number, z: number) => number> = {
  // sube hasta una loma y detrás cae: la Acrópolis asoma al otro lado
  camino: (x, z) => 3.6 * suave(-8, 34, -z) - 9 * suave(34, 62, -z) + suave(1, 4.5, Math.abs(x - senda(z))) * (0.22 * Math.sin(x * 0.7 + 1) * Math.cos(z * 0.45) + 0.12 * Math.sin(x * 1.9 + z * 0.8)),
  portico: (_x, z) => ESCALON.alto * Math.min(3, Math.max(0, 3 - Math.ceil(z / ESCALON.fondo))),
  libreria: () => 0,
  plaza: () => 0,
  puerto: () => MUELLE,
  // llano ante la pared; a la derecha sube hasta la boca
  caverna: (x, z) => BOCA.suelo * suave(-0.4, -5.6, z) * suave(1.9, 3.4, x),
};

/** Olas que avanzan hacia la cámara: dirección (x, z), largo, altura (m, con fuerza 1) y fase. mar.ts las pasa a GLSL. */
export const OLAS = [
  [0.24, 0.97, 34, 2.1, 0.4],
  [-0.42, 0.91, 19, 1, 1.9],
  [0.8, 0.6, 11.5, 0.42, 4.1],
  [-0.71, 0.7, 6.4, 0.2, 2.6],
  [0.3, 0.95, 3.7, 0.09, 5.2],
] as const;
export const CRESTA = 1.7; // > 1: crestas agudas y valles anchos

/** Altura del mar en un punto y un segundo: mueve el agua, los barcos, a quien flota y la cámara. */
export const ola = (x: number, z: number, t: number, fuerza: number) =>
  OLAS.reduce((y, [dx, dz, largo, alto, fase]) => {
    const k = (2 * Math.PI) / largo;
    const s = (Math.sin(k * (dx * x + dz * z) - Math.sqrt(9.8 * k) * t + fase) + 1) / 2;
    return y + fuerza * alto * (2 * s ** CRESTA - 1);
  }, 0);
