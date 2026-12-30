// Qué suena y cuándo en cada toma, sacado del mismo cálculo que mueve los cuerpos (poses.ts): el paso suena justo
// cuando el pie toca el suelo. Función pura, sin three.js; los reproduce BandaSonora.tsx.
import {camaraDe} from './camaras.ts';
import {enBosque, type Encuadre, type LugarSilueta, type Toma} from './guion.ts';
import {cauce, enPuente, marcas} from './mapa.ts';
import {BROTA, llegadaDe, palmadasDe, pisadasDe, SALTITO} from './poses.ts';
import {RAYOS} from './posesMar.ts';
import {pisadasZenon} from './posesTierra.ts';

/** Cada sonido es una carpeta de estilo.narrado.animada.sonidos.carpeta; si tiene varios archivos, se alternan. */
export const sonidos = ['arroyo', 'pasoHierba', 'pasoMadera', 'aleteo', 'viento', 'destello', 'salto', 'respiracion', 'temporal', 'calma', 'trueno', 'pasoTierra', 'papiro', 'llama', 'puerto', 'brisa', 'alba', 'cueva', 'cadena', 'noche', 'palmada', 'brote'] as const;
export type Sonido = (typeof sonidos)[number];

/** `t`: segundo de la toma; `dura`: hasta cuándo suena si no es un golpe suelto; `fuerza`: 0 a 1, por la distancia. */
export type Golpe = {sonido: Sonido; t: number; dura?: number; fuerza: number};

const cerca: Record<Encuadre, number> = {detalle: 1, primerPlano: 0.85, medio: 0.8, general: 0.7, aereo: 0.6};

/** Golpes de una toma de `dura` segundos. `palabras`: segundo en que acaba cada una (para "aCompas"). */
export const sonidosDe = (toma: Toma, dura: number, palabras: number[] = []): Golpe[] => {
  const fuerza = cerca[toma.plano];
  const {lugar} = toma;
  const golpes = toma.acciones.flatMap((a): Golpe[] => {
    if (!enBosque(lugar)) {
      if (a.hace === 'caminar') return pisadasZenon(a, lugar, palabras).map(({t}) => ({sonido: 'pasoTierra', t, fuerza}));
      if (a.hace === 'levantarse') return [{sonido: 'cadena', t: 0.2, fuerza}];
      if (a.hace === 'leer') return [{sonido: 'papiro', t: 0.1, fuerza}];
      return a.hace === 'despertar' ? [{sonido: 'llama', t: 0.3, fuerza}] : [];
    }
    const pasos = pisadasDe(a, palabras).map(({t, punto}): Golpe => ({sonido: enPuente(punto[0], punto[2]) ? 'pasoMadera' : 'pasoHierba', t, fuerza}));
    if (a.sigue) return pasos; // el arranque ya sonó en la toma anterior
    const llegada = llegadaDe(a, toma, palabras);
    switch (a.hace) {
      case 'volar': {
        if (a.quien !== 'Bufanda') return [{sonido: 'aleteo', t: 0, dura: llegada + 0.4, fuerza}, {sonido: 'destello', t: llegada - 0.15, fuerza}];
        // un vuelo largo es una ráfaga; una caída corta, apenas un soplo
        const [de, a2] = [marcas[a.en], marcas[a.hasta!]];
        return [{sonido: 'viento', t: 0, fuerza: Math.min(1, 0.25 + Math.hypot(a2.x - de.x, a2.z - de.z) / 4)}];
      }
      case 'acompanar':
        return [{sonido: 'aleteo', t: 0, dura: llegada + 0.4, fuerza}];
      case 'asustarse':
        return [{sonido: 'salto', t: 0.06, fuerza}];
      case 'alegrarse':
        // cada saltito: sube, y cae sobre las dos patas
        return [0, 1].flatMap((k): Golpe[] => [{sonido: 'salto', t: k * SALTITO, fuerza: 0.7 * fuerza}, {sonido: 'pasoHierba', t: (k + 1) * SALTITO, fuerza}]);
      case 'plantar':
      case 'escarbar':
        return palmadasDe(a, palabras).map((t) => ({sonido: 'palmada', t, fuerza: a.hace === 'plantar' && a.aCompas ? 1 : 0.6}));
      case 'brotar':
        return [{sonido: 'brote', t: BROTA, fuerza: 1}];
      case 'florecer':
        return [{sonido: 'destello', t: 0.9, fuerza: 1}];
      case 'respirar':
        return [{sonido: 'respiracion', t: 0, fuerza: 1}];
      default:
        return pasos;
    }
  });
  return golpes.filter((g) => g.t >= 0 && g.t < dura).map((g) => (g.dura ? {...g, dura: Math.min(g.dura, dura)} : g));
};

const RETARDO = 0.3; // s del rayo a su trueno: ~100 m

/**
 * Truenos de una tormenta que ocupa de `desde` a `hasta` (s de la escena, sin contar sus cortes): el trueno cruza de una
 * toma a otra, pero calla cuando la tormenta acaba. `t` es de la escena.
 */
export const truenosDe = (desde: number, hasta: number): Golpe[] =>
  RAYOS.map((r) => r + RETARDO).filter((t) => t >= desde && t < hasta - 0.4).map((t) => ({sonido: 'trueno', t, dura: hasta - t, fuerza: 1}));

type Fondo = {sonido: Sonido; nivel: number};
const fondos: Record<LugarSilueta, Fondo> = {
  tormenta: {sonido: 'temporal', nivel: 1},
  gris: {sonido: 'calma', nivel: 1}, dia: {sonido: 'calma', nivel: 1}, amanecer: {sonido: 'calma', nivel: 1},
  puerto: {sonido: 'puerto', nivel: 1},
  camino: {sonido: 'brisa', nivel: 1}, porticoFrio: {sonido: 'brisa', nivel: 0.8}, portico: {sonido: 'brisa', nivel: 0.5},
  caminoAlba: {sonido: 'alba', nivel: 1},
  plaza: {sonido: 'alba', nivel: 0.8},
  caverna: {sonido: 'cueva', nivel: 1}, salida: {sonido: 'cueva', nivel: 0.45},
  libreria: {sonido: 'brisa', nivel: 0.1}, // casi en silencio, para que se note el cambio
};
/** Sonido de fondo de una toma y cuánto se oye, de 0 a 1. En el bosque, el arroyo: más cuanto más cerca está lo que se ve. */
export const fondoDe = (toma: Toma): Fondo => {
  if (!enBosque(toma.lugar)) return fondos[toma.lugar];
  if (toma.lugar === 'bosqueNoche') return {sonido: 'noche', nivel: 1};
  const {mira: [x, , z]} = camaraDe(toma, 0.5, 0, 9 / 16);
  return {sonido: 'arroyo', nivel: 1 / (1 + ((z - cauce(x)) / 1.2) ** 2)};
};
