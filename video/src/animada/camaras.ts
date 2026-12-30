// La cámara de cada toma, como función pura del avance de la toma (0 a 1). Se mueve en todos los fotogramas aunque
// los personajes se dibujen cada dos: así el movimiento de cámara es suave y el del dibujo, de dibujo.
import {estilo} from '../estilo.ts';
import {decorados, type Accion, type DelBosque, type EnSilueta, type Encuadre, type LugarSilueta, type Toma} from './guion.ts';
import {arroyo, marcas, ola, pisoDe, suelo, type Marca, type Punto} from './mapa.ts';
import {posarContraluz} from './posesMar.ts';

export type Camara = {posicion: Punto; mira: Punto; fov: number; ladeo?: number};

const c = estilo.narrado.animada.camaras;

/** Punto del cuerpo que centra cada encuadre, en metros sobre la posición del personaje. */
const altura: Record<DelBosque, Record<Encuadre, number>> = {
  Zorrito: {general: 0.55, medio: 0.68, primerPlano: 0.78, detalle: 0.08, aereo: 0.55},
  Lumi: {general: 0, medio: 0.08, primerPlano: 0.14, detalle: 0, aereo: 0},
  Bufanda: {general: 0, medio: 0, primerPlano: 0, detalle: 0, aereo: 0},
  Semilla: {general: 0.75, medio: 0.5, primerPlano: 0.3, detalle: 0.14, aereo: 0.5},
};

/** Lumi es la mitad de grande: en un primer plano la cámara se acerca más. */
const cercania = {Zorrito: 1, Lumi: 0.64, Bufanda: 1.05, Semilla: 0.86} as const;

/** Lo que se ve con "enfoca": "arroyo": el agua entre las piedras, junto al puente. */
const enArroyo: Punto = [0.5, arroyo.agua + 0.4, 0];

const enMarca = (a: Accion, m: Marca, plano: Encuadre): Punto => {
  const {x, z, vuelo} = marcas[m];
  return [x, suelo(x, z) + (a.quien === 'Zorrito' ? 0 : vuelo) + altura[a.quien as DelBosque][plano], z];
};
const entre = (a: Punto, b: Punto, k: number) => a.map((v, i) => v + (b[i] - v) * k) as Punto;

/** `indice`: número de la toma en el video; alterna el lado desde el que se mira. `aspecto`: ancho / alto. */
export const camaraDe = (toma: Toma, u: number, indice: number, aspecto: number): Camara => {
  const {distancia, fov, lado, alza, alto} = c[toma.plano];
  const suave = u * u * (3 - 2 * u);
  const {enfoca} = toma;
  const enfocados = toma.acciones.filter((a) => enfoca === 'todos' || a.quien === enfoca || (Array.isArray(enfoca) && enfoca.includes(a.quien)));
  const solo = enfocados.length === 1 ? enfocados[0] : undefined;
  // un plano general espera a quien se acerca; los cortos lo acompañan
  const sujetoDe = (a: Accion) => entre(enMarca(a, a.en, toma.plano), enMarca(a, a.hasta ?? a.en, toma.plano), !solo ? 1 : toma.plano === 'general' ? 0.65 : suave);
  const sujetos = enfoca === 'arroyo' ? [enArroyo] : enfocados.map(sujetoDe);
  const [min, max] = [Math.min, Math.max].map((f) => [0, 1, 2].map((i) => f(...sujetos.map((s) => s[i]))) as Punto);
  const centro = entre(min, max, 0.5);
  // en un primer plano se deja aire hacia donde mira el personaje
  const mirado = toma.plano === 'primerPlano' && toma.acciones.find((a) => a.quien === solo?.mira);
  if (mirado) centro[0] += 0.08 * (enMarca(mirado, mirado.hasta ?? mirado.en, toma.plano)[0] - centro[0]);
  const mitad = Math.tan((fov * Math.PI) / 360);
  // con varios sujetos se aleja lo justo para que quepan a lo ancho, con aire a los lados
  const cabe = (max[0] - min[0] + 1.05) / (2 * mitad * aspecto);
  const base = distancia * (toma.plano === 'primerPlano' && solo ? cercania[solo.quien as DelBosque] : 1);
  const d = Math.max(base, sujetos.length > 1 ? cabe : 0) * (1 - c.avance * u);
  const giro = lado * (indice % 2 && enfoca !== 'arroyo' ? -1 : 1) * (1 - 0.15 * u);
  const mira: Punto = [centro[0], centro[1] - 2 * d * mitad * (0.5 - alto), centro[2]];
  return {fov, mira, posicion: [mira[0] + d * Math.sin(giro), centro[1] + d * alza, mira[2] + d * Math.cos(giro)]};
};

type Ajuste = {tamano: number; alto: number; giro: number; corre: number; encuadre?: number; ojos?: number; avance?: number};
/**
 * Entre Líneas va en metros reales: cuánto se aleja la cámara respecto a los encuadres de arriba (`tamano`), a qué altura
 * de la figura mira (`alto`, m), desde qué lado (`giro`), cuánto se corre el sujeto a la derecha (fracción del cuadro),
 * a qué altura del cuadro queda (`encuadre`: 0 arriba, 1 abajo), a cuánto del suelo está la cámara (`ojos`, m) y lo que
 * se acerca en la toma (`avance`; negativo, se aleja).
 */
const enSilueta: Record<EnSilueta, Ajuste> = {
  Zenon: {tamano: 1.5, alto: 1.15, giro: 0.22, corre: 0.04},
  Barco: {tamano: 6.6, alto: 4, giro: 0.12, corre: 0},
  Barca: {tamano: 2.7, alto: 1.6, giro: 0.2, corre: 0.12},
  Restos: {tamano: 1.55, alto: 0, giro: 0.35, corre: -0.05},
  Jovenes: {tamano: 1.5, alto: 0.6, giro: 0.1, corre: 0},
  Liberado: {tamano: 1.5, alto: 1.15, giro: 0.1, corre: 0},
  Prisioneros: {tamano: 1.4, alto: 0.7, giro: 0.04, corre: 0},
  Sombras: {tamano: 1.6, alto: 2, giro: 0, corre: 0},
  Diogenes: {tamano: 1.4, alto: 0.6, giro: 0.2, corre: 0},
  Alejandro: {tamano: 1.5, alto: 1.2, giro: 0.2, corre: 0},
  Tinaja: {tamano: 1.5, alto: 0.7, giro: 0.2, corre: 0},
};
/** Tomas que piden otra cosa, por lugar y encuadre y, si hace falta, por quién se enfoca. */
const enLugar: Partial<Record<`${LugarSilueta}-${Encuadre}` | `${LugarSilueta}-${Encuadre}-${EnSilueta}`, Partial<Ajuste>>> = {
  'caverna-primerPlano-Sombras': {tamano: 2.9, alto: 1.75, encuadre: 0.44, ojos: 1.5},
  'caverna-general-Prisioneros': {tamano: 1.5, alto: 1.5, encuadre: 0.42, ojos: 1.25},
  'caverna-medio-Liberado': {tamano: 1.3, alto: 1.15, giro: -0.16, corre: -0.12, encuadre: 0.56, ojos: 1.25},
  'caverna-general-Sombras': {tamano: 3.1, alto: 1.7, encuadre: 0.46, ojos: 1.5, avance: -0.32},
  'caverna-general-Liberado': {tamano: 1.3, alto: 1.1, giro: 0.14, corre: 0.02, encuadre: 0.5, ojos: 1.1},
  'caverna-medio-Prisioneros': {tamano: 2.25, alto: 1.05, giro: 0.03, encuadre: 0.43, ojos: 1.0},
  'caverna-primerPlano-Liberado': {tamano: 1.9, alto: 1.9, giro: 0.05, corre: 0, encuadre: 0.46, ojos: 1.3},
  'salida-general': {tamano: 1.5, alto: 1.2, giro: -0.12, corre: 0, encuadre: 0.5, ojos: 0.8},
  'salida-medio': {tamano: 1.6, alto: 1.25, giro: -0.1, corre: 0, encuadre: 0.42, ojos: 1.0},
  'salida-aereo': {tamano: 1.35, alto: 1.2, giro: -0.1, corre: -0.12, encuadre: 0.44, ojos: 1.35},
  'caminoAlba-medio-Liberado': {tamano: 1.25, alto: 1.3, giro: 0.1, corre: 0.06, encuadre: 0.44, ojos: 1.2},
  'caminoAlba-general-Alejandro': {tamano: 2.1, alto: 1.2, giro: 0.12, corre: 0.08, encuadre: 0.56, ojos: 0.9},
  'plaza-general-Alejandro': {tamano: 1.5, alto: 1.05, giro: 0.25, corre: -0.16, encuadre: 0.5, ojos: 1.0},
  'plaza-medio-Alejandro': {tamano: 1.95, alto: 1.05, giro: 0.26, corre: 0, encuadre: 0.44, ojos: 0.75},
  'plaza-medio-Tinaja': {tamano: 2.35, alto: 0.6, giro: 0.12, corre: 0.12, encuadre: 0.52, ojos: 0.8},
  'plaza-primerPlano-Diogenes': {tamano: 1.0, alto: 0.72, giro: 0.14, corre: 0.1, encuadre: 0.46, ojos: 0.75},
  'plaza-primerPlano-Alejandro': {tamano: 1.0, alto: 1.5, giro: 0.3, corre: 0.02, encuadre: 0.4, ojos: 1.15},
  'plaza-aereo-Diogenes': {tamano: 1.4, alto: 0.95, giro: 0.24, corre: 0.12, encuadre: 0.5, ojos: 0.95},
  'plaza-detalle-Diogenes': {tamano: 2.4, alto: 0.7, giro: 0.12, corre: 0.12, encuadre: 0.5, ojos: 0.6},
  'plaza-general-Tinaja': {tamano: 2.0, alto: 1.2, giro: 0.24, corre: 0.1, encuadre: 0.58, ojos: 1.2},
  'plaza-aereo-Tinaja': {tamano: 2.2, alto: 1.9, giro: 0.24, corre: 0.1, encuadre: 0.62, ojos: 1.2, avance: -0.14},
  'dia-medio': {tamano: 1.85, alto: 1.25, giro: 0.1, corre: -0.12, encuadre: 0.5, ojos: 1.75},
  'tormenta-medio': {tamano: 10.5, alto: 3.4, giro: -0.6, corre: -0.07},
  'camino-general': {tamano: 1.35, alto: 1.1, giro: -0.08, corre: 0, encuadre: 0.5, ojos: 1.35},
  'caminoAlba-general': {tamano: 1.2, alto: 1.1, giro: 0.12, corre: 0.06, encuadre: 0.5, ojos: 0.7},
  'porticoFrio-general': {tamano: 1.35, alto: 0.6, giro: 0.02, corre: -0.04, encuadre: 0.58, ojos: 0.6},
  'portico-general': {tamano: 1.3, alto: 1.2, giro: 0.1, corre: -0.04, encuadre: 0.36, ojos: 1.35},
  'libreria-general': {tamano: 1.12, alto: 1.2, giro: -0.12, corre: 0.06, encuadre: 0.45, ojos: 1.3},
  'libreria-medio': {tamano: 1.15, alto: 1.25, giro: 0.12, corre: 0.18, encuadre: 0.38, ojos: 1.45},
  'libreria-primerPlano': {tamano: 1.15, alto: 1.5, giro: 0.12, corre: 0.22, encuadre: 0.36, ojos: 1.45},
  'puerto-medio': {tamano: 1.45, alto: 0.55, giro: 0.14, corre: -0.1, encuadre: 0.48, ojos: 1.0},
  'puerto-primerPlano': {tamano: 0.76, alto: 0.72, giro: 0.14, corre: -0.03, encuadre: 0.46, ojos: 0.9},
  'puerto-general': {tamano: 3, alto: 1.3, giro: 0.12, corre: 0.2, encuadre: 0.5, ojos: 2.4},
};

/** Cámara de una toma en silueta: siempre de cara a la luz del fondo, y en la tormenta mecida por las olas. */
export const camaraContraluz = (toma: Toma, u: number, seg: number, t: number, aspecto: number): Camara => {
  const {distancia, fov, alza, alto} = c[toma.plano];
  const quien = toma.enfoca as EnSilueta;
  const lugar = toma.lugar as LugarSilueta;
  const {olas} = estilo.narrado.animada.contraluz[lugar];
  const poses = posarContraluz(toma, seg, t);
  const flota = poses[quien]!;
  const enAgua = Boolean(poses.Zenon?.tabla);
  const talla: Ajuste = {...enSilueta[quien], ...(enAgua ? {} : enLugar[`${lugar}-${toma.plano}`]), ...enLugar[`${lugar}-${toma.plano}-${quien}`]};
  // quien se aleja se aleja de verdad: la cámara lo sigue a medias
  const salida = posarContraluz(toma, 0, t)[quien]!.base;
  const [x, z] = [0, 2].map((i) => salida[i] + (flota.base[i] - salida[i]) * 0.3);
  // al barco se le ve subir y bajar; a quien está en el agua se le acompaña
  const y = flota.base[1] * (olas > 0.5 && !enAgua ? 0.5 : 1) + (enAgua ? 0.2 : talla.alto);
  const d = distancia * talla.tamano * (enAgua ? 0.85 : 1) * (1 - (talla.avance ?? c.avance) * u);
  const mitad = Math.tan((fov * Math.PI) / 360);
  const giro = talla.giro * (1 - 0.3 * u);
  const [px, pz] = [x + d * Math.sin(giro), z + d * Math.cos(giro)];
  const corre = 2 * d * mitad * aspecto * talla.corre;
  const mira: Punto = [x - corre * Math.cos(giro), y - 2 * d * mitad * (0.5 - (talla.encuadre ?? alto)), z + corre * Math.sin(giro)];
  const decorado = decorados[lugar];
  const enTierra = decorado !== 'mar';
  const altura = talla.ojos !== undefined ? (enTierra ? pisoDe[decorado as keyof typeof pisoDe](px, decorado === 'portico' ? 9 : pz) : flota.base[1]) + talla.ojos : toma.plano === 'aereo' ? y + d * alza : enAgua ? y + 0.15 : y + d * (alza - 0.12);
  return {
    fov,
    mira,
    posicion: [px, enTierra ? altura : Math.max(ola(px, pz, t, olas) + 0.35 + 0.045 * d, altura), pz], // nunca bajo el agua
    ladeo: olas > 0.5 ? 0.035 * Math.sin(t * 1.15) + 0.012 * Math.sin(t * 2.7) : 0.004 * Math.sin(t * 0.9),
  };
};
