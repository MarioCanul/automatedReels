// Actuación en el mar: como poses.ts, funciones puras del tiempo y sin three.js. Todo lo que flota toma su altura y su
// inclinación de `ola`, la misma función que dibuja el agua: nada se hunde ni vuela por su cuenta.
import {estilo} from '../estilo.ts';
import {decorados, type EnSilueta, type LugarSilueta, type Toma} from './guion.ts';
import {marcas, ola, pisoDe, type Punto} from './mapa.ts';
import {posarEnTierra, posarOyentes, posarPresos} from './posesTierra.ts';

const contraluz = estilo.narrado.animada.contraluz;

/** Posición y giro de algo que flota. `giro`: cabeceo, rumbo (0 = a cámara) y balanceo, aplicados en orden YXZ. */
export type Flota = {base: Punto; giro: Punto};
export type PoseMar = Flota & {
  t: number; // segundo de la escena, para la tela y las cuerdas
  fuerza: number; // de las olas
  vela: boolean; // desplegada: la Barca, al navegar o lista para salir; el Barco, entera en lugar de rasgada
  gente?: PoseMar[]; // Jovenes, en el orden de OYENTES, o Prisioneros, en el de PRESOS
  cuerpo?: Cuerpo; // las personas
  larga?: boolean; // la sombra en el suelo se alarga hacia la cámara: sol muy bajo
  enSombra?: number; // cuánto le tapan el sol: 0 a 1
  suelta?: number; // la cadena del preso: 0 puesta, 1 caída en el suelo; sin ella, no se dibuja
  desfile?: {seg: number; sola: boolean}; // Sombras: las que pasan o, `sola`, la de quien está delante
  tabla?: Flota; // a la que se agarra
  piezas?: Flota[]; // Restos, en el orden de RESTOS
};
/** Zenón en su propio espacio: origen a sus pies (o en el agua, si flota) y +z, hacia donde mira. */
export type Cuerpo = {
  pelvis: Punto;
  torso: Punto; // cabeceo, giro, ladeo
  cabeza: Punto;
  manos: [Punto, Punto];
  pies: [Punto, Punto];
  viento: number; // cuánto levanta la capa: 0 colgando, 1 horizontal
  mojada: boolean; // la capa flota extendida sobre el agua
  rasgos: boolean; // ojos y cejas
  sentado?: boolean; // la túnica cubre los muslos y la capa descansa en el asiento
  codo?: Punto; // hacia dónde sale el codo derecho, si no es a su sitio
  papiro?: number; // cuánto tiene desenrollado entre las manos: 0 a 1
};

/** Segundos de la escena en que cae un rayo en la tormenta. El trueno (sonidos.ts) sale de aquí. */
export const RAYOS = [0.62, 2.05, 3.45, 4.9, 8.3];
/** Brillo del cielo, de 0 a 1: cada rayo son dos golpes de luz seguidos que se apagan. */
export const relampago = (t: number) =>
  Math.max(0, ...RAYOS.flatMap((r) => [[r, 1], [r + 0.17, 0.75]]).map(([r, k]) => (t < r ? 0 : k * Math.exp(-(t - r) * 9))));

/** Apoya una figura de `largo` × `ancho` en las olas: la proa sube con la suya y las bordas, con las suyas. */
export const flotar = (x: number, z: number, rumbo: number, t: number, fuerza: number, largo: number, ancho: number, calado = 0): Flota => {
  const [s, c] = [Math.sin(rumbo), Math.cos(rumbo)];
  const [l, a] = [largo * 0.4, ancho * 0.5];
  const [proa, popa] = [ola(x + s * l, z + c * l, t, fuerza), ola(x - s * l, z - c * l, t, fuerza)];
  const [estribor, babor] = [ola(x + c * a, z - s * a, t, fuerza), ola(x - c * a, z + s * a, t, fuerza)];
  return {
    base: [x, (proa + popa + estribor + babor) / 4 - calado, z],
    giro: [-Math.atan2(proa - popa, 2 * l), rumbo, Math.atan2(estribor - babor, 2 * a)],
  };
};

/** Un punto de lo que flota (p. ej. la cubierta) llevado al mundo. */
export const enFlota = ({base, giro: [cx, ry, bz]}: Flota, [x, y, z]: Punto): Punto => {
  const [x1, y1] = [x * Math.cos(bz) - y * Math.sin(bz), x * Math.sin(bz) + y * Math.cos(bz)];
  const [y2, z2] = [y1 * Math.cos(cx) - z * Math.sin(cx), y1 * Math.sin(cx) + z * Math.cos(cx)];
  return [base[0] + x1 * Math.cos(ry) + z2 * Math.sin(ry), base[1] + y2, base[2] - x1 * Math.sin(ry) + z2 * Math.cos(ry)];
};

const RUMBO_BARCO = 1; // de tres cuartos
const AL_SOL = Math.atan2(marcas.haciaElSol.x, marcas.haciaElSol.z);
const VELOCIDAD = 1.5; // m/s de la barca al navegar
const RUMBO_TINAJA = -1.02; // hacia dónde mira su boca
export const CUBIERTA: Punto = [-0.26, 0.02, -0.85]; // dónde pisa Zenón en la barca
export const CUBIERTA_BARCO: Punto = [-1.05, 0.75, -1.5]; // y en su barco: junto a la carga, del lado de la cámara

/** Lo que queda del naufragio: sitio, rumbo, tamaño y calado de cada pieza (figuras.ts las dibuja en este orden). */
export const RESTOS = [
  {x: -0.25, z: 0.55, rumbo: 0.5, largo: 2.3, ancho: 0.4, calado: 0.02}, // tabla con el jirón rojo
  {x: 0.75, z: -1.5, rumbo: 2.1, largo: 1.7, ancho: 0.36, calado: 0.03}, // tabla
  {x: -1.0, z: -2.9, rumbo: -0.35, largo: 1.5, ancho: 0.3, calado: 0.02}, // tabla
  {x: 0.25, z: -0.75, rumbo: 1.15, largo: 3.2, ancho: 1.9, calado: 0}, // vela con su verga
  {x: 1.05, z: 0.75, rumbo: 0.9, largo: 0.7, ancho: 0.4, calado: 0.05}, // ánfora
] as const;

const barcaDe = (toma: Toma, t: number, seg: number, fuerza: number): Flota | undefined => {
  const a = toma.acciones.find((o) => o.quien === 'Barca');
  if (!a) return undefined;
  const [de, hasta] = [marcas[a.en], marcas[a.hasta ?? a.en]];
  const tramo = Math.hypot(hasta.x - de.x, hasta.z - de.z);
  const k = tramo ? Math.min(1, (VELOCIDAD * seg) / tramo) : 0;
  return flotar(de.x + (hasta.x - de.x) * k, de.z + (hasta.z - de.z) * k, tramo ? Math.atan2(hasta.x - de.x, hasta.z - de.z) : AL_SOL, t, fuerza, 5, 1.6, 0.08);
};

/** Poses de una toma en el mar: `seg` es su segundo y `t`, el de la escena (el reloj de las olas no se corta con la toma). */
export const posarContraluz = (toma: Toma, seg: number, t: number, palabras: number[] = []): Partial<Record<EnSilueta, PoseMar>> => {
  const lugar = toma.lugar as LugarSilueta;
  const fuerza = contraluz[lugar].olas;
  const comun = {t, fuerza, vela: false, ...(lugar === 'plaza' ? {larga: true} : {})};
  const barca = barcaDe(toma, t, seg, fuerza);
  const poses: Partial<Record<EnSilueta, PoseMar>> = {};
  const conRasgos = <P extends {cuerpo: Omit<Cuerpo, 'rasgos'>}>(p: P) => ({...comun, ...p, cuerpo: {...p.cuerpo, rasgos: contraluz.rasgos}});
  const barco = toma.acciones.some((o) => o.quien === 'Barco') ? flotar(marcas.altaMar.x, marcas.altaMar.z, RUMBO_BARCO, t, fuerza, 14, 4.6, 0.3) : undefined;
  for (const a of toma.acciones) {
    const {x, z} = marcas[a.en];
    if (a.quien === 'Barco') {
      const f = barco!;
      // en el temporal, la vela rasgada y escorado; en calma navega entero
      poses.Barco = lugar === 'tormenta' ? {...comun, ...f, giro: [f.giro[0], f.giro[1] + 0.05 * Math.sin(t * 0.7), f.giro[2] - 0.17 - 0.11 * Math.sin(t * 1.4)]} : {...comun, ...f, vela: true};
    } else if (a.quien === 'Barca') {
      poses.Barca = {...comun, ...barca!, vela: a.hace === 'navegar' || lugar === 'puerto'};
    } else if (a.quien === 'Restos') {
      const piezas = RESTOS.map((p, i) => flotar(x + p.x + 0.03 * seg * Math.sin(i * 2.1), z + p.z + 0.05 * seg, p.rumbo + 0.035 * seg * (i % 2 ? 1 : -1), t, fuerza, p.largo, p.ancho, p.calado));
      poses.Restos = {...comun, base: [x, 0, z], giro: [0, 0, 0], piezas};
    } else if (a.quien === 'Jovenes') {
      poses.Jovenes = {...comun, base: [x, 0, z], giro: [0, 0, 0], gente: posarOyentes(a, t, lugar).map(conRasgos)};
    } else if (a.quien === 'Prisioneros') {
      poses.Prisioneros = {...comun, base: [x, 0, z], giro: [0, 0, 0], gente: posarPresos(a, seg, t).map((p) => ({...conRasgos(p), suelta: 0}))};
    } else if (a.quien === 'Sombras') {
      poses.Sombras = {...comun, base: [x, 0, z], giro: [0, 0, 0], desfile: {seg, sola: a.hace === 'quieto'}};
    } else if (a.quien === 'Tinaja') {
      poses.Tinaja = {...comun, base: [x, pisoDe.plaza(x, z), z], giro: [0, RUMBO_TINAJA, 0]};
    } else if (decorados[lugar] !== 'mar') {
      const pose = conRasgos(posarEnTierra(a, seg, t, lugar, palabras, toma.acciones.find((o) => o.quien === a.mira)?.en));
      const atado = a.hace === 'levantarse' ? Math.min(1, Math.max(0, (seg - 0.15) / 0.35)) : a.quien === 'Liberado' && lugar === 'caverna' && a.hace === 'sentarse' ? 0 : undefined;
      poses[a.quien as EnSilueta] = {...pose, ...(atado === undefined ? {} : {suelta: atado})};
    } else if (a.hace === 'aferrarse') {
      const rumbo = 0.75;
      const tabla = flotar(x + 0.3 * Math.sin(rumbo), z + 0.3 * Math.cos(rumbo), rumbo, t, fuerza, 0.4, 1.9);
      tabla.base[1] = Math.max(tabla.base[1], ola(tabla.base[0], tabla.base[2], t, fuerza)) + 0.03; // sobre una cresta, el agua no la tapa por el medio
      const jadeo = Math.sin(t * 5.2);
      poses.Zenon = {
        ...comun, base: enFlota(tabla, [0, 0, -0.3]), giro: tabla.giro, tabla, // va con la tabla: sube, cabecea y se ladea con ella
        cuerpo: {
          pelvis: [0, -0.2 + 0.012 * jadeo, -0.2],
          torso: [0.72 + 0.02 * jadeo, 0.1, 0],
          cabeza: [-0.74 - 0.04 * jadeo, -0.3 + 0.12 * Math.sin(t * 0.9), 0.06],
          manos: [[-0.4, 0.075, 0.34], [0.34, 0.075, 0.4]],
          pies: [[-0.12, -0.95, -0.6], [0.12, -0.9, -0.7]],
          viento: 0, mojada: true, rasgos: contraluz.rasgos,
        },
      };
    } else {
      // de pie, con la barca bajo los pies: el cuerpo compensa parte del balanceo
      const r = Math.sin((Math.PI * 2 * t) / 3.4);
      const [cabeceo, rumbo, balanceo] = (barca ?? barco)?.giro ?? [0, AL_SOL, 0];
      poses.Zenon = {
        ...comun, base: barca ? enFlota(barca, CUBIERTA) : barco ? enFlota(barco, CUBIERTA_BARCO) : [x, 0, z], giro: [0, rumbo + (barco ? 0.45 : 0.7), 0],
        cuerpo: {
          pelvis: [0.015, 0.9, 0],
          torso: [0.03 + 0.4 * cabeceo + 0.006 * r, -0.06, 0.02 + 0.4 * balanceo],
          cabeza: [-0.04 + 0.01 * r, barco ? 0.1 : 0.85, 0.02],
          manos: [[-0.25, 0.74, 0.05 + 0.01 * r], [0.24, 0.72, 0.07]],
          pies: [[-0.13, 0.04, -0.03], [0.14, 0.04, 0.1]],
          viento: 0.62 + 0.1 * Math.sin(t * 1.3) + 0.05 * Math.sin(t * 3.1), mojada: false, rasgos: contraluz.rasgos,
        },
      };
    }
  }
  const {Diogenes, Alejandro} = poses;
  if (Diogenes && Alejandro) {
    // la sombra de Alejandro va del sol hacia la cámara: tapa a Diógenes si cae sobre él
    const [sx, sy] = contraluz[lugar].sol;
    const dz = Diogenes.base[2] - Alejandro.base[2];
    const lado = Math.abs(Diogenes.base[0] - (Alejandro.base[0] - sx * dz));
    Diogenes.enSombra = dz > 0 && 1.75 - sy * dz > 0.6 ? 1 - Math.min(1, Math.max(0, (lado - 0.3) / 0.4)) : 0;
  }
  return poses;
};
