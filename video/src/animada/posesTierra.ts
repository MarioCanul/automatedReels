// Actuación en tierra firme de Zenón y sus oyentes, de los presos de la caverna y de Diógenes y Alejandro: funciones puras del tiempo, sin three.js, como las demás.
import {decorados, type Accion, type LugarSilueta} from './guion.ts';
import {marcas, pisoDe, type Marca, type Punto} from './mapa.ts';
import {ASENTADO, caminar, type Andar} from './poses.ts';
import type {Cuerpo, Flota} from './posesMar.ts';

const suave = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const TAU = Math.PI * 2;

const pisoEn = (lugar: LugarSilueta) => pisoDe[decorados[lugar] as keyof typeof pisoDe];
/** Vencido anda despacio y encorvado; al amanecer y al entrar en la librería, erguido. */
const vencido = (lugar: LugarSilueta) => lugar === 'camino';

/** Pasos de Zenón en el segundo `seg` de la toma. */
export const marchaZenon = (a: Accion, seg: number, lugar: LugarSilueta, palabras: number[] = []) => {
  const andar: Andar = {zancada: vencido(lugar) ? 0.52 : 0.62, separacion: 0.08, alza: vencido(lugar) ? 0.06 : 0.1, suelo: pisoEn(lugar)};
  return caminar(a.en, a.hasta!, seg + (a.sigue ? ASENTADO : 0), vencido(lugar) ? 0.66 : 0.52, a.aCompas ? palabras : [], andar);
};

/** Cuándo toca el suelo cada pie (s de la toma) y dónde: de aquí salen sus sonidos. */
export const pisadasZenon = (a: Accion, lugar: LugarSilueta, palabras: number[] = []) => marchaZenon(a, 0, lugar, palabras).pisadas.map((p) => ({...p, t: p.t - (a.sigue ? ASENTADO : 0)}));

const base: Omit<Cuerpo, 'rasgos'> = { // quieto y de pie
  pelvis: [0, 0.945, 0], torso: [0.02, 0, 0], cabeza: [-0.03, 0, 0],
  manos: [[-0.25, 0.74, 0.05], [0.25, 0.74, 0.05]], pies: [[-0.1, 0, -0.02], [0.11, 0, 0.05]], viento: 0.06, mojada: false,
};
const mezclar = (a: Punto, b: Punto, k: number) => a.map((v, i) => v + (b[i] - v) * k) as Punto;

/** Intensidad de la lámpara de la librería: crece con lo que despierta en él. */
export const llamaDe = (a: Accion | undefined, seg: number) => (a?.hace === 'despertar' ? 0.6 + 1.2 * suave(0.35, 1.7, seg) : a?.hace === 'leer' ? 0.6 : 0.3);

/** Sentado en el suelo, abrazado a las rodillas; `i` cambia el ritmo de cada uno. */
const enElSuelo = (t: number, i = 0): typeof base => {
  const r = Math.sin(t * 1.7 + i * 2);
  return {
    ...base, pelvis: [0, 0.12, 0], torso: [0.2 + 0.012 * r, 0, 0.03 * (i % 2 ? -1 : 1)], cabeza: [-0.3 + 0.02 * r, 0.12 * Math.sin(t * 0.7 + i * 1.9), 0],
    manos: [[-0.12, 0.42, 0.42], [0.12, 0.42, 0.42]], pies: [[-0.13, 0, 0.5], [0.13, 0, 0.46]], viento: 0.02, sentado: true,
  };
};
const AL_FONDO = Math.PI; // de cara a la pared

/** Diógenes, sentado en la boca de su tinaja: recostado, con una pierna estirada. */
const enLaTinaja = (a: Accion, seg: number, t: number): {rumbo: number; cuerpo: typeof base} => {
  const r = Math.sin((TAU * t) / 3.8);
  const cuerpo: typeof base = {
    ...base, pelvis: [0, 0.13, 0], torso: [-0.2 + 0.01 * r, 0, 0.02], cabeza: [0.12 + 0.012 * r, 0.05 * Math.sin(t * 0.6), 0.02],
    manos: [[-0.13, 0.47, 0.3], [0.28, 0.06, -0.08]], pies: [[-0.13, 0, 0.42], [0.12, 0, 0.8]], sentado: true,
  };
  if (a.hace === 'hablar') {
    // levanta la mano y la aparta hacia un lado, dos veces: «quítate de ahí»
    const alza = suave(0.25, 0.8, seg);
    const barre = Math.sin(Math.max(0, seg - 0.8) * 3.6) * Math.exp(-0.45 * Math.max(0, seg - 0.8));
    return {rumbo: -1.75, cuerpo: {...cuerpo, torso: [-0.1 + 0.01 * r, 0.1 * barre, 0.02], cabeza: [-0.3 * alza, 0.12 * barre, 0], manos: [mezclar([-0.13, 0.47, 0.3], [-0.24 - 0.22 * barre, 0.98 + 0.04 * barre, 0.36], alza), [0.28, 0.06, -0.08]]}};
  }
  if (a.hace === 'volverse') {
    const [g, h] = [suave(0.15, 0.85, seg), suave(0.35, 1.3, seg)];
    return {rumbo: -1.6 + 0.2 * h, cuerpo: {...cuerpo, torso: [-0.16, 0.42 * h, 0.02], cabeza: [0.06, 0.05 + 0.72 * g, 0]}};
  }
  // al sol: la cabeza atrás y las manos en la nuca o en el suelo
  if (a.hace === 'contemplar') return {rumbo: -1.6, cuerpo: {...cuerpo, torso: [-0.36 + 0.012 * r, 0, 0.03], cabeza: [-0.12 + 0.015 * r, 0.05 * Math.sin(t * 0.5), 0.05], manos: [[-0.24, 0.04, -0.2], [0.27, 0.04, -0.2]]}};
  return {rumbo: -1.6, cuerpo};
};

/** Pose de una persona en tierra en el segundo `seg` de la toma (`t`, el de la escena, mueve respiración y tela). `mira`: la marca de aquel a quien mira. */
export const posarEnTierra = (a: Accion, seg: number, t: number, lugar: LugarSilueta, palabras: number[], mira?: Marca): Flota & {cuerpo: Omit<Cuerpo, 'rasgos'>} => {
  const {x, z} = marcas[a.en];
  const r = Math.sin((TAU * t) / 3.4);
  const enPie = (rumbo: number, cuerpo: Partial<typeof base>): Flota & {cuerpo: Omit<Cuerpo, 'rasgos'>} => ({base: [x, pisoEn(lugar)(x, z), z], giro: [0, rumbo, 0], cuerpo: {...base, ...cuerpo}});

  const cueva = decorados[lugar] === 'caverna';
  if (a.quien === 'Diogenes') {
    const {rumbo, cuerpo} = enLaTinaja(a, seg, t);
    return enPie(rumbo, cuerpo);
  }
  switch (a.hace) {
    case 'levantarse': {
      // adelanta el cuerpo sobre los pies, que no se mueven, y se yergue; al final alza la cabeza
      const k = suave(0.25, 1.35, seg);
      const [abajo, arriba] = [enElSuelo(t), {...base, torso: [-0.03, 0, 0] as Punto, cabeza: [-0.12, 0, 0] as Punto}];
      const z = 0.47 * suave(0.2, 1.1, seg);
      return enPie(AL_FONDO, {
        pelvis: [0, abajo.pelvis[1] + (0.945 - abajo.pelvis[1]) * k, z], torso: [abajo.torso[0] * (1 - k) - 0.03 * k + 0.62 * Math.sin(Math.PI * k), 0, 0], cabeza: mezclar(abajo.cabeza, arriba.cabeza, k),
        manos: [0, 1].map((i): Punto => mezclar(abajo.manos[i], [arriba.manos[i][0], arriba.manos[i][1], 0.5], suave(0.15, 1.2, seg))) as [Punto, Punto],
        pies: abajo.pies, viento: 0.04, sentado: k < 0.42,
      });
    }
    case 'deslumbrarse': {
      // la luz lo echa atrás: se tapa la cara con el antebrazo y luego lo baja un poco para mirar
      const [k, baja] = [suave(0.05, 0.45, seg), suave(1.3, 2.4, seg)];
      return enPie(-1.8, {
        torso: [-0.1 * k + 0.05 * baja, 0.1 * k, 0.03 * k], cabeza: [0.24 * k - 0.16 * baja, 0.14 * k, 0],
        manos: [mezclar([-0.25, 0.74, 0.05], [-0.3, 0.95, 0.16], k), mezclar([0.25, 0.74, 0.05], [-0.07, 1.66 + 0.06 * baja, 0.12 + 0.03 * baja], k)], pies: [[-0.1, 0, 0.12], [0.11, 0, -0.16]], codo: [0.45, 0.2, 0.85],
        viento: 0.42 + 0.1 * Math.sin(t * 1.5) + 0.04 * Math.sin(t * 3.2),
      });
    }
    case 'caminar': {
      const m = marchaZenon(a, seg, lugar, palabras);
      const k = m.andando;
      const ciclo = Math.PI * m.fase; // un paso = media vuelta
      const [s, c] = [Math.sin(m.rumbo), Math.cos(m.rumbo)];
      const pena = vencido(lugar) ? 1 : 0;
      const vaiven = Math.cos(ciclo);
      return {
        base: m.base, giro: [0, m.rumbo, 0],
        cuerpo: {
          ...base,
          pelvis: [0.015 * Math.sin(ciclo) * k, 0.94 - 0.025 * pena + k * (0.045 * Math.abs(Math.sin(ciclo)) - 0.055), 0],
          torso: [0.06 + 0.13 * pena, 0.09 * k * vaiven, 0.02 * k * Math.sin(ciclo)],
          cabeza: [pena ? 0.34 + 0.03 * Math.sin(ciclo * 2) : -0.1, -0.07 * k * vaiven, 0],
          manos: [-1, 1].map((l): Punto => [l * (0.24 - 0.02 * pena), 0.75 - 0.03 * pena, 0.05 + 0.08 * pena + k * (0.19 - 0.09 * pena) * vaiven * l]) as [Punto, Punto],
          // los pies se calculan en el mundo y se pasan al espacio del cuerpo: no resbalan aunque gire
          pies: m.pies.map(([px, py, pz]): Punto => {
            const [dx, dz] = [px - m.base[0], pz - m.base[2]];
            return [dx * c - dz * s, py - m.base[1], dx * s + dz * c];
          }) as [Punto, Punto],
          viento: lugar === 'caminoAlba' ? 0.5 + 0.12 * Math.sin(t * 1.4) + 0.05 * Math.sin(t * 3.3) : 0.12 + 0.04 * Math.sin(t * 1.9),
        },
      };
    }
    case 'abatirse': {
      // sentado y encogido: los codos en las rodillas y la frente en la mano
      return enPie(0.5, {
        pelvis: [0, 0.13, -0.02], torso: [0.62 + 0.015 * r, 0.05, 0.03], cabeza: [0.42 + 0.02 * r, 0.12, 0.05],
        manos: [[-0.14, 0.2, 0.52], [0.045, 0.57 - 0.01 * r, 0.5]], pies: [[-0.15, -0.4, 0.5], [0.16, -0.4, 0.42]], sentado: true,
      });
    }
    case 'sentarse':
    case 'volverse': {
      if (cueva) {
        // con la salida al lado, acaba por volver la cabeza hacia ella
        const cuerpo = enElSuelo(t);
        if (lugar === 'salida') cuerpo.cabeza = [cuerpo.cabeza[0] + 0.15 * suave(1.4, 2.6, seg), -0.85 * suave(1.2, 2.5, seg), 0];
        return enPie(AL_FONDO, cuerpo);
      }
      // en el borde del muelle, con las piernas colgando: mira el agua y luego el horizonte; al volverse gira primero la cabeza y luego los hombros
      const g = a.hace === 'volverse' ? suave(0.1, 0.75, seg) : 0;
      const h = a.hace === 'volverse' ? suave(0.3, 1.2, seg) : 0;
      return enPie(1.95 - 0.3 * h, {
        pelvis: [0, 0.13, 0], torso: [0.1 + 0.012 * r - 0.06 * h, -0.62 * h, 0.02], cabeza: [(a.hace === 'sentarse' ? 0.3 * suave(3, 1.6, seg) : 0) - 0.04 + 0.01 * r, 0.12 - 0.92 * g, 0.03 * g],
        manos: [mezclar([-0.2, 0.2, 0.34], [-0.2, 0.2, 0.36], h), mezclar([0.17, 0.2, 0.36], [0.3, 0.05, 0.02], h)],
        pies: [[-0.12, -0.42 + 0.02 * r, 0.42 + 0.03 * r], [0.13, -0.45 - 0.02 * r, 0.4 - 0.03 * r]], viento: 0.14 + 0.05 * Math.sin(t * 1.7), sentado: true,
      });
    }
    case 'leer':
    case 'despertar': {
      // desenrolla el papiro ante él; al despertar lo olvida entre las manos y levanta la cabeza
      const abre = a.hace === 'leer' ? suave(0.05, 0.9, seg) : 1;
      const k = a.hace === 'despertar' ? suave(0.3, 1.35, seg) : 0;
      const ancho = 0.07 + 0.15 * abre;
      const alto = 1.13 - 0.03 * k + 0.004 * r;
      return enPie(a.hace === 'leer' ? -0.95 : -1.2, {
        torso: [0.1 - 0.12 * k, 0, 0], cabeza: [0.42 - 0.62 * k + 0.02 * r, 0.1 * Math.sin(t * 1.1) * abre * (1 - k), 0],
        manos: [[-ancho, alto, 0.38], [ancho, alto, 0.38]], papiro: abre,
      });
    }
    case 'hablar': {
      const golpe = 0.5 + 0.5 * Math.sin(seg * 3.3);
      return enPie(cueva ? 0.2 : 0.55, {
        torso: [0.05 + 0.03 * golpe, 0.12 * Math.sin(seg * 1.4), 0], cabeza: [0.12 + 0.05 * Math.sin(seg * 2.6), 0.22 * Math.sin(seg * 1.2 + 0.5), 0],
        manos: [[-0.2, 0.98, 0.2], [0.36, 1.2 + 0.09 * golpe, 0.4 + 0.04 * golpe]], viento: cueva ? 0.03 : 0.12 + 0.05 * Math.sin(t * 1.6),
      });
    }
    default: // contemplar
      if (cueva) return enPie(AL_FONDO - 0.25, {cabeza: [-0.16 - 0.1 * suave(0, 5, seg) + 0.01 * r, 0, 0], torso: [0.01 + 0.006 * r, 0, 0], viento: 0.03});
      // frente a alguien, erguido y con una mano en la cadera
      if (mira) return enPie(Math.atan2(marcas[mira].x - x, marcas[mira].z - z), {cabeza: [0.2 + 0.01 * r, 0, 0], torso: [-0.03 + 0.006 * r, 0, 0], manos: [[-0.25, 0.74, 0.05], [0.24, 1.0, 0.1]], pies: [[-0.13, 0, 0.02], [0.14, 0, 0.06]], viento: 0.3 + 0.1 * Math.sin(t * 1.4) + 0.04 * Math.sin(t * 3.1)});
      return enPie(2.5, {cabeza: [-0.05 + 0.01 * r, 0.25, 0], torso: [0.02 + 0.006 * r, 0, 0], viento: 0.55 + 0.1 * Math.sin(t * 1.3)});
  }
};

/** Quienes escuchan a Zenón: dos sentados en los escalones y uno de pie, de espaldas a la cámara. */
export const OYENTES = [
  {x: -0.8, z: -2, rumbo: 2, sentado: true},
  {x: 0.3, z: -1.5, rumbo: -2.75, sentado: true},
  {x: 0.95, z: -0.1, rumbo: -2.75, sentado: false},
] as const;
export const posarOyentes = (a: Accion, t: number, lugar: LugarSilueta): (Flota & {cuerpo: Omit<Cuerpo, 'rasgos'>})[] =>
  OYENTES.map(({x, z, rumbo, sentado}, i) => {
    const [px, pz] = [marcas[a.en].x + x, marcas[a.en].z + z];
    const r = Math.sin(t * 1.7 + i * 2);
    const cuerpo: Partial<typeof base> = sentado
      ? {pelvis: [0, 0.12, 0], torso: [0.16 + 0.012 * r, 0, 0.04 * (i ? -1 : 1)], cabeza: [-0.42 + 0.02 * r, 0.1 * Math.sin(t * 0.8 + i), 0], manos: [[-0.12, 0.42, 0.42], [0.12, 0.42, 0.42]], pies: [[-0.13, 0, 0.5], [0.13, 0, 0.46]], sentado: true}
      : {torso: [0.02 + 0.006 * r, 0, 0], cabeza: [-0.16, 0.06 * Math.sin(t * 0.9), 0.03], manos: [[-0.2, 0.98, 0.24], [0.14, 1.0, 0.27]]};
    return {base: [px, pisoEn(lugar)(px, pz), pz], giro: [0, rumbo, 0], cuerpo: {...base, ...cuerpo}};
  });

/** Los otros dos presos, a los lados del que se suelta. Al reír sacuden los hombros y echan la cabeza atrás. */
export const PRESOS = [{x: -0.92, z: 0.12}, {x: 0.9, z: -0.1}] as const;
export const posarPresos = (a: Accion, seg: number, t: number): (Flota & {cuerpo: Omit<Cuerpo, 'rasgos'>})[] =>
  PRESOS.map(({x, z}, i) => {
    const cuerpo = enElSuelo(t, i + 1);
    if (a.hace === 'reir') {
      const k = suave(0.05 + 0.18 * i, 0.4 + 0.18 * i, seg);
      const risa = Math.abs(Math.sin(seg * (15 + 1.6 * i) + i));
      cuerpo.torso = [0.2 - 0.3 * k + 0.05 * k * risa, 0.2 * k * (i ? 1 : -1), cuerpo.torso[2]];
      cuerpo.cabeza = [-0.3 - 0.22 * k + 0.1 * k * risa, 0.35 * k * (i ? 1 : -1), 0.06 * k * Math.sin(seg * 3 + i)];
      cuerpo.pelvis = [0, 0.12 + 0.012 * k * risa, 0];
    }
    return {base: [marcas[a.en].x + x, 0, marcas[a.en].z + z], giro: [0, AL_FONDO + 0.16 * (i ? 1 : -1), 0], cuerpo};
  });
