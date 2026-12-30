// Actuación: cada pose es una función pura del tiempo (mismo segundo, misma pose), sin three.js. Así Remotion puede
// dibujar los fotogramas sueltos y en paralelo, y las pruebas comprueban los pies sin GPU.
import type {Caption} from '@remotion/captions';
import {random} from 'remotion';
import type {Accion, DelBosque, NombrePersonaje, Toma} from './guion.ts';
import {marcas, suelo, type Marca, type Punto} from './mapa.ts';

export type Cara = {
  parpadeo: number; // 0 abiertos, 1 cerrados
  ojos: number; // tamaño: > 1 muy abiertos
  cejas: number; // altura, −1 a 1
  pena: number; // extremo interior de las cejas: 1 preocupado, −1 decidido
  sonrisa: number; // −1 a 1
  boca: number; // 0 cerrada, 1 abierta
  mirar: [number, number]; // pupilas: −1 a 1 en x (derecha de la cámara) y en y (arriba)
};

/** Pose en el espacio del personaje: el origen es el suelo bajo su cuerpo y +z, hacia donde mira. */
export type Pose = {
  base: Punto; // posición en el mundo
  giro: number; // hacia dónde mira el cuerpo (0 = a cámara)
  cadera: number; // altura respecto a la de reposo
  aplasta: number; // > 0 se encoge y ensancha, < 0 se estira
  torso: Punto; // cabeceo, giro, ladeo (radianes)
  cabeza: Punto;
  manos: [Punto, Punto]; // desde cada hombro; x positivo = hacia fuera
  pies: [Punto, Punto];
  puntas: [number, number]; // cabeceo de cada pie: > 0 punta abajo
  rodillas: number; // > 0 se juntan (al temblar)
  bufanda: boolean; // Zorrito la lleva puesta
  cola: {alza: number; onda: number; fase: number};
  orejas: number; // 0 arriba, 1 gachas
  aleteo: number; // fase de las alas (Lumi)
  cara: Cara;
  // Semilla
  crece?: number; // 0 solo tierra, 1 brote, 2 flor
  terrones?: number; // segundos desde que escarban en ella
};

export const caraNeutra: Cara = {parpadeo: 0, ojos: 1, cejas: 0, pena: 0, sonrisa: 0.5, boca: 0, mirar: [0, 0]};

export const reposo: Pose = {
  base: [0, 0, 0],
  giro: 0,
  cadera: 0,
  aplasta: 0,
  torso: [0, 0, 0],
  cabeza: [0, 0, 0],
  manos: [[0.06, -0.2, 0.05], [0.06, -0.2, 0.05]],
  pies: [[-0.09, 0, 0], [0.09, 0, 0]],
  puntas: [0, 0],
  rodillas: 0,
  bufanda: true,
  cola: {alza: 0.55, onda: 0.05, fase: 0},
  orejas: 0,
  aleteo: 0,
  cara: caraNeutra,
};

const TAU = Math.PI * 2;
const limitar = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const suave = (desde: number, hasta: number, x: number) => {
  const u = limitar((x - desde) / (hasta - desde));
  return u * u * (3 - 2 * u);
};
/** De 0 a 1 pasándose un poco y volviendo: lo que da peso a un gesto. */
const muelle = (t: number, frecuencia = 13, freno = 7) => (t <= 0 ? 0 : 1 - Math.exp(-freno * t) * Math.cos(frecuencia * t));
const mezclar = <T>(a: T, b: T, k: number): T => {
  if (typeof a === 'number') return (a + ((b as number) - a) * k) as T;
  if (Array.isArray(a)) return a.map((x, i) => mezclar(x, (b as unknown[])[i], k)) as T;
  return Object.fromEntries(Object.entries(a as object).map(([c, x]) => [c, mezclar(x, (b as Record<string, unknown>)[c], k)])) as T;
};
/** Giro de a hasta b por el lado corto. */
const girar = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

// --- desplazamiento -------------------------------------------------------------------------------------------------

/** Cómo anda alguien: largo del paso, de cada pie al eje del cuerpo, cuánto levanta el pie y qué terreno pisa. */
export type Andar = {zancada: number; separacion: number; alza: number; suelo: (x: number, z: number) => number};
const ANDAR_ZORRITO: Andar = {zancada: 0.27, separacion: 0.09, alza: 0.085, suelo};
const vuela = (quien: NombrePersonaje) => quien !== 'Zorrito';

export type Marcha = {
  base: Punto;
  rumbo: number; // hacia dónde avanza
  pies: [Punto, Punto]; // en el mundo
  puntas: [number, number];
  fase: number; // pasos dados, con decimales; crece solo mientras camina
  andando: number; // 1 caminando, 0 parado
  llegada: number; // segundos desde que se paró (negativo si aún camina)
  avance: number; // parte del camino recorrida, de 0 a 1
  pisadas: Pisada[];
};

/** Cada vez que un pie toca el suelo: de aquí salen también los sonidos (sonidos.ts). */
export type Pisada = {t: number; punto: Punto};


/**
 * Camina de una marca a otra con pasos enteros: un pie queda clavado en el suelo mientras el otro avanza, y el cuerpo
 * va siempre a medio camino entre los dos. Los dos últimos pasos acaban a la par en la marca de llegada.
 * Con `palabras` (el segundo en que acaba cada una) da un paso por palabra: el pie cae en la pausa, donde se oye.
 */
export const caminar = (desde: Marca, hasta: Marca, t: number, paso: number, palabras: number[] = [], {zancada, separacion, alza, suelo}: Andar = ANDAR_ZORRITO): Marcha => {
  const [a, b] = [marcas[desde], marcas[hasta]];
  const D = Math.hypot(b.x - a.x, b.z - a.z);
  const rumbo = Math.atan2(b.x - a.x, b.z - a.z);
  const [dx, dz] = [Math.sin(rumbo), Math.cos(rumbo)];
  const total = D > 0 ? Math.max(2, Math.round(D / zancada) + 1) : 0;
  const huella = (k: number) => (k < 0 || !total ? 0 : D * Math.min(1, (k + 1) / (total - 1)));
  const n = palabras.length;
  const caidas = Array.from({length: total}, (_, k) => (k < n ? palabras[k] : (n ? palabras[n - 1] : 0) + (k - n + 1) * paso));
  const dados = caidas.filter((c) => c <= t).length;
  const inicio = (k: number) => Math.max(k ? caidas[k - 1] : -Infinity, caidas[k] - paso);
  const fase = dados >= total ? total : dados + limitar((t - inicio(dados)) / (caidas[dados] - inicio(dados)));
  const k = Math.min(Math.floor(fase), total - 1);
  const u = fase - k;
  const enSuelo = (i: number, d: number): Punto => {
    const s = i ? separacion : -separacion; // eje lateral del cuerpo: (cos rumbo, −sen rumbo)
    const [x, z] = [a.x + dx * d + dz * s, a.z + dz * d - dx * s];
    return [x, suelo(x, z), z];
  };
  const movil = ((k % 2) + 2) % 2;
  const [de, al] = [enSuelo(movil, huella(k - 2)), enSuelo(movil, huella(k))];
  const fijo = enSuelo(1 - movil, huella(k - 1));
  const avance = suave(0, 1, u);
  const alto = total ? Math.sin(Math.PI * u) : 0;
  const desnivel = al[1] > de[1] ? suave(0, 0.55, u) : suave(0.45, 1, u); // sube pronto y baja tarde: libra el borde del puente
  const pie: Punto = [de[0] + (al[0] - de[0]) * avance, de[1] + (al[1] - de[1]) * desnivel + alza * alto, de[2] + (al[2] - de[2]) * avance];
  const medio = (huella(k - 1) + huella(k - 2) + (huella(k) - huella(k - 2)) * u) / 2;
  const puntas: [number, number] = [0, 0];
  puntas[movil] = total ? 0.6 * Math.sin(TAU * Math.min(1, u * 1.05)) * (u < 0.5 ? 1 : 0.6) : 0;
  return {
    base: [a.x + dx * medio, (fijo[1] + de[1] + (al[1] - de[1]) * avance) / 2, a.z + dz * medio],
    rumbo,
    pies: movil ? [fijo, pie] : [pie, fijo],
    puntas,
    fase,
    andando: !total || t < inicio(0) ? 0 : 1 - suave(total - 0.6, total, fase),
    llegada: t - (total ? caidas[total - 1] : 0),
    avance: D ? medio / D : 1,
    pisadas: caidas.map((c, i) => ({t: c, punto: enSuelo(i % 2, huella(i))})),
  };
};

/** Cómo vuela cada uno: `arco` es lo que sube (o baja) a mitad de camino según la distancia; `vaiven`, de lado a lado. */
const VUELO = {
  Lumi: {velocidad: 1.5, minimo: 0.8, freno: 2.4, arco: () => -0.22, vaiven: 0, flota: 1},
  Bufanda: {velocidad: 1.2, minimo: 2, freno: 1.5, arco: (d: number) => 0.16 * d, vaiven: 0.17, flota: 0},
};

/** Vuelo en curva: arranca de golpe, frena y se queda flotando. Con `avance` (0 a 1) va al paso de otro. */
const volar = (quien: NombrePersonaje, desde: Marca, hasta: Marca, t: number, avance?: number) => {
  const {velocidad, minimo, freno, arco, vaiven, flota} = VUELO[quien === 'Bufanda' ? 'Bufanda' : 'Lumi'];
  const [a, b] = [marcas[desde], marcas[hasta]];
  const altura = (m: Marca) => marcas[m].vuelo + suelo(marcas[m].x, marcas[m].z);
  const D = Math.hypot(b.x - a.x, b.z - a.z, altura(hasta) - altura(desde));
  const dura = Math.max(minimo, D / velocidad);
  const curva = D && avance === undefined ? arco(Math.hypot(b.x - a.x, b.z - a.z)) : 0;
  const en = (s: number): Punto => {
    const k = avance ?? 1 - (1 - limitar(s / dura)) ** freno;
    const lado = D ? vaiven * Math.sin(Math.PI * limitar(s / dura)) * Math.sin(4.6 * s) : 0;
    return [
      a.x + (b.x - a.x) * k + lado + flota * 0.02 * Math.sin((TAU * s) / 2.9),
      altura(desde) + (altura(hasta) - altura(desde)) * k + curva * Math.sin(Math.PI * k) + flota * 0.035 * Math.sin((TAU * s) / 1.7),
      a.z + (b.z - a.z) * k,
    ];
  };
  const v = D ? limitar(1 - t / dura) : 0; // cuánto le queda de impulso
  return {base: en(t), rumbo: Math.atan2(b.x - a.x, b.z - a.z), impulso: v, llegada: t - dura};
};

// --- cara y voz -----------------------------------------------------------------------------------------------------

/** Parpadeo natural: uno por tramo de ~3 s, a deshora y distinto en cada personaje. */
const parpadeo = (t: number, semilla: string) => {
  const tramo = Math.floor(t / 2.9);
  const inicio = tramo * 2.9 + 0.5 + 1.9 * random(`parpadeo-${semilla}-${tramo}`);
  return t >= inicio && t < inicio + 0.14 ? 1 : 0;
};

/** Apertura de la boca (0 a 1) mientras la voz dice cada palabra: un golpe por sílaba. */
export const bocaDe = (subtitulos: Caption[], ms: number) => {
  const p = subtitulos.find((s) => ms >= s.startMs && ms < s.endMs);
  if (!p) return 0;
  const silabas = Math.max(1, (p.text.normalize('NFD').match(/[aeiouy]+/gi) ?? []).length);
  const u = ((ms - p.startMs) / (p.endMs - p.startMs)) * silabas;
  return 0.25 + 0.75 * Math.abs(Math.sin(Math.PI * u));
};

// --- acciones -------------------------------------------------------------------------------------------------------

const alturas: Record<DelBosque, number> = {Zorrito: 0.8, Lumi: 0.16, Bufanda: 0, Semilla: 0.1};
const alturaCabeza = (quien: NombrePersonaje) => alturas[quien as DelBosque]; // el esquema no deja a los del mar en el bosque
const PASO = {caminar: 0.34, animarse: 0.44} as const;
const RESPIRO = 0.62; // lo que tarda en tomar aire antes de animarse

const inicioDe = (a: Accion) => (a.hace === 'animarse' ? RESPIRO : 0);

export const ASENTADO = 2; // segundos que se saltan con "sigue": pasado cualquier arranque
const tiempoDe = (a: Accion, t: number) => t + (a.sigue ? ASENTADO : 0);

/** Marcha de quien camina en el segundo t de la toma. `palabras`: segundo en que acaba cada una (para "aCompas"). */
export const marchaDe = (a: Accion, t: number, palabras: number[] = []) =>
  caminar(a.en, a.hasta ?? a.en, tiempoDe(a, t) - inicioDe(a), PASO[a.hace === 'animarse' ? 'animarse' : 'caminar'], a.aCompas ? palabras : []);

/** Cada pisada de quien camina, con el segundo de la toma en que cae (negativo si fue antes de empezar). */
export const pisadasDe = (a: Accion, palabras: number[] = []): Pisada[] =>
  vuela(a.quien) || !a.hasta ? [] : marchaDe(a, 0, palabras).pisadas.map((p) => ({...p, t: p.t + inicioDe(a) - tiempoDe(a, 0)}));

type Trayecto = {base: Punto; rumbo: number; llegada: number; impulso: number; marcha?: Marcha};

/** Dónde está un personaje en el segundo t de la toma: el suelo bajo sus pies o, si vuela, su cuerpo. */
const trayectoDe = (a: Accion, t: number, toma: Toma, palabras: number[]): Trayecto => {
  if (!vuela(a.quien)) {
    const marcha = marchaDe(a, t, palabras);
    return {...marcha, impulso: 0, marcha};
  }
  const guia = a.hace === 'acompanar' && toma.acciones.find((o) => o.quien === a.mira);
  if (!guia) return volar(a.quien, a.en, a.hasta ?? a.en, tiempoDe(a, t) - inicioDe(a));
  // la media de los últimos instantes de quien camina: arranca y frena suave, un poco por detrás
  const pasos = [0.1, 0.25, 0.4, 0.55].map((r) => marchaDe(guia, t - r, palabras));
  const media = (f: (m: Marcha) => number) => pasos.reduce((s, m) => s + f(m) / pasos.length, 0);
  return {...volar(a.quien, a.en, a.hasta ?? a.en, t, media((m) => m.avance)), impulso: 0.45 * media((m) => m.andando), llegada: pasos[0].llegada - 0.2};
};

/** Segundo de la toma en que acaba de desplazarse. */
export const llegadaDe = (a: Accion, toma: Toma, palabras: number[] = []) => -trayectoDe(a, 0, toma, palabras).llegada;

/** Lo que dura cada saltito de alegría, de suelo a suelo. */
export const SALTITO = 0.55;

/** Segundos de la toma en que las patas golpean la tierra: al ritmo de la voz ("aCompas") o despacio, con cuidado. */
export const palmadasDe = (a: Accion, palabras: number[] = []) => {
  if (a.hace === 'escarbar') return Array.from({length: 14}, (_, i) => 0.55 + 0.21 * i);
  if (!a.aCompas || !palabras.length) return Array.from({length: 9}, (_, i) => 0.62 + 0.86 * i);
  return palabras.reduce<number[]>((s, p) => (p >= 0.35 && p - (s.at(-1) ?? -1) >= 0.4 ? [...s, p] : s), []);
};
/** De 0 (en el suelo) a 1 (en alto): dónde van las patas entre una palmada y la siguiente. */
const enAlto = (t: number, golpes: number[]) => {
  const k = golpes.findIndex((g) => g > t);
  if (k < 0) return 0;
  const [antes, ahora] = [k ? golpes[k - 1] : Math.min(0, golpes[0] - 0.7), golpes[k]];
  const u = Math.max(0, 1 - (ahora - t) / Math.min(0.62, ahora - antes)); // sube despacio y cae de golpe
  return u < 0.7 ? suave(0, 0.7, u) : 1 - ((u - 0.7) / 0.3) ** 2;
};

type Gesto = Omit<Pose, 'base' | 'giro' | 'pies' | 'puntas' | 'bufanda'> & {salto: number};
const calma: Gesto = {...reposo, salto: 0};
const con = (cambios: Partial<Omit<Gesto, 'cara'>>, cara: Partial<Cara> = {}): Gesto => ({...calma, ...cambios, cara: {...caraNeutra, ...cara}});

const respirar = (t: number) => Math.sin((TAU * t) / 2.7);
const contento = (t: number) => con({aplasta: 0.02 * Math.sin(t * 9), manos: [[0.17, 0.13, 0.05], [0.17, 0.13, 0.05]], cola: {alza: 0.85, onda: 0.12, fase: t * 9}}, {sonrisa: 1, boca: 0.75, cejas: 0.5});

/** Cuerpo y cara de cada acción; el desplazamiento y la mirada se suman después. */
const gestoDe = (a: Accion, t: number, llegada: number, boca: number, palabras: number[] = []): Gesto => {
  const r = respirar(t);
  const quieto = con({aplasta: 0.012 * r, torso: [0, 0, 0.02 * Math.sin((TAU * t) / 5.3)], manos: [[0.06, -0.2 + 0.006 * r, 0.05], [0.06, -0.2 + 0.006 * r, 0.05]], cola: {alza: 0.55, onda: 0.05, fase: t * 2.6}});
  switch (a.hace) {
    default: // quieto, caminar
      return quieto;
    case 'plantar':
    case 'escarbar': {
      // agachado sobre la tierra: golpea con las dos patas a la vez o escarba con una y otra
      const cava = a.hace === 'escarbar';
      const golpes = palmadasDe(a, palabras);
      const alza = cava ? 0 : enAlto(t, golpes);
      const pata = (i: number): Punto => {
        const c = cava ? Math.sin(((t - 0.55) / 0.42) * TAU + i * Math.PI) * suave(0.2, 0.55, t) : 0;
        return [-0.045, -0.055 + 0.15 * alza + 0.07 * Math.max(0, c), 0.27 - 0.05 * alza - 0.07 * c];
      };
      return con(
        {cadera: -0.125, aplasta: 0.03 - 0.03 * alza, torso: [0.74 - 0.1 * alza, 0, cava ? 0.05 * Math.sin(t * 15) : 0], cabeza: [-0.42 + 0.08 * alza, 0, 0.04 * Math.sin(t * 2.3)], manos: [pata(0), pata(1)], cola: {alza: 0.95, onda: cava ? 0.1 : 0.05, fase: t * (cava ? 14 : 5)}, orejas: cava ? 0.35 : 0.1},
        cava ? {ojos: 1.1, cejas: -0.2, pena: -0.5, sonrisa: -0.1, mirar: [0, -0.6]} : {sonrisa: 0.8, cejas: 0.2, mirar: [0, -0.5]},
      );
    }
    case 'esperar':
    case 'preguntar':
    case 'dormir': {
      // sentado, con las patas estiradas; una marca el tiempo (los pies, en `posar`)
      const base = {cadera: -0.15, torso: [-0.06 + 0.012 * r, 0, 0] as Punto, manos: [[0.0, -0.17, 0.15], [0.0, -0.17, 0.15]] as [Punto, Punto]};
      if (a.hace === 'esperar') return con({...base, aplasta: 0.012 * r, cabeza: [0.04, 0, 0.05 * Math.sin(t * 1.3)], cola: {alza: 0.35, onda: 0.11, fase: t * 7}}, {sonrisa: 0.85, cejas: 0.35});
      if (a.hace === 'preguntar') return con({...base, aplasta: 0.02 - 0.02 * boca, torso: [0.05, 0, 0.02 * Math.sin(t * 3)], cabeza: [-0.06, 0, 0.16 + 0.03 * Math.sin(t * 2.4)], manos: [[0.1, -0.1 - 0.02 * boca, 0.12], [0.1, -0.1 - 0.02 * boca, 0.12]], orejas: 0.6, cola: {alza: 0.15, onda: 0.03, fase: t * 3}}, {boca: 0.8 * boca, sonrisa: -0.45, pena: 0.9, cejas: 0.35, ojos: 1.08});
      const sueno = Math.sin((TAU * t) / 3.6);
      return con({...base, aplasta: 0.05 + 0.028 * sueno, torso: [0.12 + 0.02 * sueno, 0, 0.05], cabeza: [0.3 + 0.05 * sueno, 0.1, 0.14], orejas: 0.75, cola: {alza: 0.12, onda: 0.01, fase: t}}, {parpadeo: 1, sonrisa: 0.45});
    }
    case 'volar':
    case 'acompanar': {
      // al llegar saluda con la mano
      const saludo = suave(0, 0.25, llegada);
      const mano: Punto = [0.17, 0.12, 0.05 + 0.05 * Math.sin(t * 13)];
      return mezclar(con({manos: [[0.07, -0.14, -0.1], [0.07, -0.14, -0.1]]}, {sonrisa: 0.8}), con({manos: [[0.07, -0.15, 0.08], mano], cabeza: [0, 0, 0.08]}, {sonrisa: 1, cejas: 0.3, boca: 0.35}), saludo);
    }
    case 'hablar': {
      const golpe = 0.5 + 0.5 * Math.sin(t * 4.1);
      return con(
        {
          aplasta: -0.02 * boca,
          torso: [0.06 + 0.03 * golpe, 0, 0.04 * Math.sin(t * 2.1)],
          cabeza: [0.05 * Math.sin(t * 5.2), 0, 0.08 * Math.sin(t * 2.6 + 1)],
          manos: [[0.07, -0.1 + 0.03 * golpe, 0.12], [0.14, 0.03 + 0.07 * golpe, 0.12]],
          cola: {alza: 0.6, onda: 0.06, fase: t * 3.4},
        },
        {boca, sonrisa: 0.9, cejas: 0.25 + 0.35 * golpe},
      );
    }
    case 'asustarse': {
      // se estira de golpe, da un saltito y se encoge con las patas en el pecho; después tiembla
      const respingo = con({aplasta: -0.1, cabeza: [-0.12, 0, 0], manos: [[0.17, 0.02, 0.05], [0.17, 0.02, 0.05]], cola: {alza: 0.95, onda: 0, fase: 0}}, {ojos: 1.32, cejas: 1, pena: 0.4, sonrisa: -0.3, boca: 0.55});
      const temblor = Math.sin(t * 41) * (0.35 + 0.65 * Math.exp(-1.2 * Math.max(0, t - 0.5)));
      const mirada = a.mira ? 0 : Math.tanh(4 * Math.sin(t * 1.9 - 0.6)); // vigila a un lado y a otro
      const encogido = con(
        {cadera: -0.035, rodillas: 0.3 + 0.55 * Math.sin(t * 41), aplasta: 0.06 + 0.012 * r, torso: [-0.1, 0, 0.014 * temblor], cabeza: [0.12, 0.2 * mirada, 0.02 * temblor], manos: [[-0.045, 0.01, 0.165], [-0.045, 0.02 + 0.004 * temblor, 0.165]], orejas: 0.85 + 0.05 * temblor, cola: {alza: 0.1, onda: 0.02, fase: t * 9}},
        {ojos: 1.16, cejas: 0.45, pena: 1, sonrisa: -0.75, mirar: [0.6 * mirada, a.mira ? 0 : -0.3]},
      );
      const g = t < 0.2 ? mezclar(quieto, respingo, suave(0, 0.14, t)) : mezclar(respingo, encogido, muelle(t - 0.2));
      return {...g, salto: 0.07 * Math.sin(Math.PI * limitar((t - 0.06) / 0.26))};
    }
    case 'animarse': {
      // cierra los ojos y toma aire, los abre decidido y, si avanza, lo hace con los brazos en equilibrio
      const aire = con({aplasta: -0.07, cadera: 0.015, torso: [-0.08, 0, 0], cabeza: [-0.1, 0, 0], manos: [[0.05, -0.13, 0.1], [0.05, -0.13, 0.1]], orejas: 0.35}, {parpadeo: 1, pena: 0.3, sonrisa: 0.1});
      const decidido = con({manos: [[0.19, -0.04, 0.03], [0.19, -0.04, 0.03]], cola: {alza: 0.75, onda: 0.05, fase: t * 4}}, {pena: -0.7, cejas: -0.15, sonrisa: 0.75, mirar: a.hasta ? [0, -0.5] : [0, 0]});
      const g = t < RESPIRO - 0.12 ? mezclar(quieto, aire, suave(0, 0.35, t)) : mezclar(aire, decidido, muelle(t - RESPIRO + 0.12, 11, 9));
      // la cara se apoya en el muelle, pero los ojos no: medio cerrados parecerían dormidos
      if (t >= RESPIRO - 0.12) g.cara.parpadeo = 0;
      return mezclar(g, contento(t), muelle(llegada - 0.05, 12, 8) * (llegada > 0.05 ? 1 : 0));
    }
    case 'alcanzar': {
      // el viento le cierra los ojos y lo echa atrás; enseguida se estira hacia lo que se va volando
      const viento = con({aplasta: 0.03, torso: [-0.16, 0, 0], manos: [[0.05, -0.05, 0.14], [0.05, -0.05, 0.14]], orejas: 0.8, cola: {alza: 0.3, onda: 0.08, fase: t * 12}}, {parpadeo: 1, cejas: -0.2, sonrisa: -0.2});
      const tiron = Math.sin(t * 9);
      const estira = con({cadera: 0.02, aplasta: -0.07 + 0.012 * tiron, torso: [0.15, 0, -0.07], manos: [[0.08, -0.1, 0], [0.07, 0.2 + 0.025 * tiron, 0.17]], orejas: 0.25, cola: {alza: 0.8, onda: 0.07, fase: t * 7}}, {ojos: 1.22, cejas: 0.9, pena: 0.6, sonrisa: -0.3, boca: 0.5});
      const g = t < 0.4 ? mezclar(quieto, viento, suave(0, 0.15, t)) : mezclar(viento, estira, muelle(t - 0.4, 11, 8));
      if (t >= 0.4) g.cara.parpadeo = 0;
      return g;
    }
    case 'respirar': {
      // llena el pecho con los ojos cerrados, suelta el aire y los abre tranquilo
      const pecho = suave(0, 1.05, t) * (1 - suave(1.15, 2.1, t));
      const calmado = suave(1.2, 2.1, t);
      const g = con(
        {aplasta: -0.075 * pecho + 0.012 * r * calmado, cadera: 0.018 * pecho, torso: [-0.11 * pecho, 0, 0], cabeza: [-0.13 * pecho + 0.04 * calmado, 0, 0], manos: [[0.05, -0.19 + 0.08 * pecho, 0.06 + 0.07 * pecho], [0.05, -0.19 + 0.08 * pecho, 0.06 + 0.07 * pecho]], orejas: 0.5 * (1 - calmado), cola: {alza: 0.4 + 0.2 * calmado, onda: 0.04, fase: t * 2.6}},
        {parpadeo: t < 1.95 ? suave(0, 0.2, t) : 0, pena: 0.5 * (1 - calmado), sonrisa: 0.05 + 0.75 * calmado, boca: 0.3 * suave(1.1, 1.25, t) * (1 - suave(1.7, 1.95, t))},
      );
      return g;
    }
    case 'alegrarse': {
      // dos saltitos y se queda moviendo la cola
      const brinco = t < 2 * SALTITO ? Math.abs(Math.sin((Math.PI * t) / SALTITO)) : 0;
      const g = mezclar(contento(t), con({aplasta: 0.015 * Math.sin(t * 5), cabeza: [0, 0, 0.05 * Math.sin(t * 2.4)], manos: [[0.02, -0.06, 0.15], [0.02, -0.06, 0.15]], cola: {alza: 0.8, onda: 0.1, fase: t * 9}}, {sonrisa: 1, cejas: 0.35}), suave(1.1, 1.6, t));
      return {...g, aplasta: g.aplasta + 0.05 - 0.11 * brinco - 0.05 * suave(1.0, 1.3, t), salto: 0.12 * brinco};
    }
  }
};

/** La bufanda no tiene cara ni patas: su pose es cuánto ondea y cuánto le cuelgan las puntas al posarse. */
const posarBufanda = (a: Accion, t: number, {base, llegada}: Trayecto): Pose => {
  const aire = a.hasta ? 1 - suave(-0.35, 0.15, llegada) : 0;
  return {...reposo, base, torso: [0.35 * aire * Math.sin(t * 3.1), 0.5 * aire * Math.sin(t * 2.3), 0.5 * aire * Math.sin(t * 4.2 + 0.4)], cola: {alza: 1 - aire, onda: 0.014 + 0.08 * aire, fase: t * (a.hasta ? 9 : 2.4)}};
};

/** Pose completa de un personaje en el segundo t de su acción: desplazamiento, gesto, mirada y parpadeo. */
/** Hacia dónde mira quien trabaja la tierra: casi de perfil, para que se vean las patas. */
const AL_SUELO = 1.12;
const enTierra = (a: Accion) => a.hace === 'plantar' || a.hace === 'escarbar';
const sentado = (a: Accion) => ['esperar', 'preguntar', 'dormir'].includes(a.hace);

/** La semilla: un montoncito de tierra del que sale un brote y luego una flor. */
export const BROTA = 0.12; // s de la toma en que asoma
const posarSemilla = (a: Accion, t: number): Pose => {
  const {x, z} = marcas[a.en];
  const crece = a.hace === 'brotar' ? limitar(muelle(t - BROTA, 11, 6), 0, 1.25) : a.hace === 'florecer' ? 1 + suave(0.1, 2.1, t) + 0.035 * Math.sin((t - 1.9) * 9) * Math.exp(-2.2 * Math.max(0, t - 1.9)) * suave(1.7, 1.9, t) : 0;
  return {...reposo, base: [x, suelo(x, z), z], giro: 0.05 * Math.sin(t * 1.3), crece, ...(a.hace === 'removerse' ? {terrones: t - 0.55} : {})};
};

const posar = (a: Accion, t: number, boca: number, trayecto: Trayecto, objetivo?: {ahora: Punto; final: Punto}, palabras: number[] = []): Pose => {
  const {base, rumbo, llegada, impulso, marcha} = trayecto;
  const flota = !marcha;
  const g = gestoDe(a, t, a.hasta ? llegada : -1, boca, palabras);

  // el cuerpo mira a cámara, a medias hacia su objetivo, o hacia donde avanza; gira al llegar
  const hacia = (p: Punto) => Math.atan2(p[0] - base[0], p[2] - base[2]);
  const frente = enTierra(a) ? AL_SUELO : objetivo ? limitar(0.35 * hacia(objetivo.final), -0.5, 0.5) : 0;
  const giro = !a.hasta ? frente : flota ? girar(rumbo * 0.8, frente, suave(-0.35, 0.15, llegada)) : girar(rumbo, frente, suave(0, 0.35, llegada));

  const pose: Pose = {...structuredClone(g), base, giro, pies: reposo.pies, puntas: [0, 0], bufanda: true, aleteo: t * 36};
  if (marcha) {
    const [c, n] = [Math.cos(giro), Math.sin(giro)];
    // los pies se calculan en el mundo y se pasan al espacio del cuerpo: aunque gire, no resbalan
    pose.pies = marcha.pies.map(([x, y, z]): Punto => {
      const [dx, dz] = [x - base[0], z - base[2]];
      return [dx * c - dz * n, y - base[1] + g.salto, dx * n + dz * c];
    }) as [Punto, Punto];
    pose.puntas = marcha.puntas;
    pose.cadera += g.salto;
    const k = marcha.andando;
    if (k > 0) {
      const ciclo = Math.PI * marcha.fase; // un paso = media vuelta
      const rebote = Math.abs(Math.sin(ciclo));
      const vaiven = Math.cos(ciclo);
      pose.cadera += k * (0.026 * rebote - 0.016);
      pose.aplasta += k * (0.03 - 0.045 * rebote);
      pose.torso = [pose.torso[0] + k * 0.07, k * 0.13 * vaiven, pose.torso[2] + k * 0.045 * Math.sin(ciclo)];
      pose.cabeza = [pose.cabeza[0] - k * (0.05 + 0.04 * Math.cos(2 * ciclo - 0.7)), pose.cabeza[1] - k * 0.13 * vaiven, pose.cabeza[2] - k * 0.03 * Math.sin(ciclo - 0.5)];
      pose.orejas += k * 0.12 * Math.abs(Math.sin(ciclo - 0.6));
      pose.cola = {alza: pose.cola.alza, onda: pose.cola.onda + 0.05 * k, fase: ciclo};
      if (a.hace === 'caminar') {
        pose.manos = pose.manos.map(([x, y, z], i): Punto => [x + 0.02 * k, y + 0.02 * k, z + k * 0.13 * vaiven * (i ? 1 : -1)]) as [Punto, Punto];
      }
    }
  }
  if (sentado(a)) {
    // las patas por delante; una da golpecitos mientras espera
    pose.pies = [[-0.1, 0.015, 0.23], [0.1, 0.015, 0.23]];
    pose.puntas = [-0.75, -0.75 + (a.hace === 'esperar' ? 0.4 * Math.max(0, Math.sin(t * 7)) : 0)];
  } else if (enTierra(a)) pose.pies = [[-0.12, 0, -0.06], [0.12, 0, -0.02]];
  if (flota) {
    // se inclina hacia donde va, tanto como impulso le queda
    pose.torso = [pose.torso[0] + 0.5 * impulso, pose.torso[1], pose.torso[2] - 0.35 * impulso * Math.sin(rumbo - giro)];
    pose.cola = {alza: 0, onda: 0.012 + 0.02 * impulso, fase: t * 5};
  }

  if (objetivo) {
    // la cabeza sigue al objetivo en vivo (hasta donde da el cuello) y los ojos ponen el resto
    const [dx, dy, dz] = objetivo.ahora.map((v, i) => v - base[i] - (i === 1 ? alturaCabeza(a.quien) : 0));
    const lateral = Math.atan2(Math.sin(hacia(objetivo.ahora) - giro), Math.cos(hacia(objetivo.ahora) - giro));
    const alza = Math.atan2(dy, Math.hypot(dx, dz));
    const [cuello, nuca] = [limitar(lateral, -0.6, 0.6), limitar(alza, -0.45, 0.45)];
    pose.cabeza = [pose.cabeza[0] - 0.7 * nuca, pose.cabeza[1] + 0.6 * cuello, pose.cabeza[2]];
    pose.cara.mirar = [limitar(lateral - 0.6 * cuello, -1, 1), limitar(1.4 * alza, -1, 1)];
  }
  pose.cara.parpadeo = Math.max(pose.cara.parpadeo, parpadeo(t, `${a.quien}-${a.hace}`));
  return pose;
};

/**
 * Pose de todos los personajes de una toma en su segundo t. `boca`: la voz en ese instante (bocaDe); `palabras`: el
 * segundo en que acaba cada palabra de la toma, para quien camina "aCompas".
 */
export const posarToma = (toma: Toma, t: number, boca = 0, palabras: number[] = []): Partial<Record<NombrePersonaje, Pose>> => {
  const cabezaDe = (a: Accion, s: number): Punto => {
    const [x, y, z] = trayectoDe(a, s, toma, palabras).base;
    // de la semilla se mira lo que ya ha crecido
    if (a.quien === 'Semilla') return [x, suelo(x, z) + 0.1 + 0.95 * Math.max(0, posarSemilla(a, tiempoDe(a, s)).crece! - 1), z];
    return [x, y + alturaCabeza(a.quien), z];
  };
  const suelta = toma.acciones.some((a) => a.quien === 'Bufanda');
  return Object.fromEntries(
    toma.acciones.map((a) => {
      const otro = toma.acciones.find((o) => o.quien === a.mira);
      const trayecto = trayectoDe(a, t, toma, palabras);
      if (a.quien === 'Semilla') return [a.quien, posarSemilla(a, tiempoDe(a, t))];
      if (a.quien === 'Bufanda') return [a.quien, posarBufanda(a, tiempoDe(a, t), trayecto)];
      return [a.quien, {...posar(a, tiempoDe(a, t), boca, trayecto, otro && {ahora: cabezaDe(otro, t), final: cabezaDe(otro, 60)}, palabras), bufanda: !suelta}];
    }),
  );
};
