// Junta escenario, reparto, contorno de tinta y cámara en un canvas, y dibuja un instante cuando se le pide.
import * as THREE from 'three';
import {OutlineEffect} from 'three/addons/effects/OutlineEffect.js';
import {estilo} from '../estilo.ts';
import {crearBosque} from './bosque.ts';
import type {Camara} from './camaras.ts';
import {crearCielo, crearLuz, iluminar} from './contraluz.ts';
import {figuras} from './figuras.ts';
import {decorados, enBosque, type DelBosque, type EnSilueta, type Lugar, type LugarSilueta} from './guion.ts';
import {crearMar} from './mar.ts';
import type {Pose} from './poses.ts';
import type {PoseMar} from './posesMar.ts';
import {reparto} from './reparto.ts';
import {decorados3D, LUZ_LAMPARA, LUZ_PARED, tiembla} from './tierra.ts';

const a = estilo.narrado.animada;

/** `baja`: fracción del alto que baja lo que se ve, sin cambiar la perspectiva (como descentrar la lente). */
export type Instante = {t: number; camara: Camara; baja?: number; recuadro?: [number, number, number, number]} & (
  | {lugar: 'bosque' | 'bosqueNoche'; poses: Partial<Record<DelBosque, Pose>>}
  | {lugar: LugarSilueta; poses: Partial<Record<EnSilueta, PoseMar>>; seg: number; llama: number; entra: boolean} // segundo de la toma, lámpara y si alguien cruza la puerta
);

/** Escena vacía de color liso para la hoja de personajes: la misma luz del bosque, sin escenario. */
const crearEstudio = () => {
  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#e9f1e4');
  const sol = new THREE.DirectionalLight(a.luz.sol, a.luz.intensidad);
  sol.position.set(...a.luz.direccion);
  escena.add(sol, new THREE.HemisphereLight(a.luz.cielo, a.luz.rebote, a.luz.relleno));
  return {escena, aplicar: () => undefined};
};

type Actores<P> = Record<string, {grupo: THREE.Group; aplicar: (pose: P, camara: THREE.Camera) => void}>;
/** Coloca a quien sale en la toma y esconde al resto. */
const posarTodos = <P>(actores: Actores<P>, poses: Partial<Record<string, P>>, camara: THREE.Camera) => {
  for (const [nombre, {grupo, aplicar}] of Object.entries(actores)) {
    const pose = poses[nombre];
    grupo.visible = Boolean(pose);
    if (pose) aplicar(pose, camara);
  }
};

/** `lugares`: solo se construyen los escenarios que usa la escena. 'estudio' es el bosque vacío. */
export const crearMundo = (lienzo: HTMLCanvasElement, ancho: number, alto: number, lugares: (Lugar | 'estudio')[] = ['bosque']) => {
  const dibujante = new THREE.WebGLRenderer({canvas: lienzo, antialias: true, preserveDrawingBuffer: true});
  dibujante.setSize(ancho, alto, false);
  dibujante.shadowMap.enabled = true;
  const tinta = new OutlineEffect(dibujante);
  tinta.autoClear = true; // three 0.188 lo lee pero no lo define: sin esto no borra el fotograma anterior
  const camara = new THREE.PerspectiveCamera(35, ancho / alto, 0.1, 60);

  const crearTierra = () => {
    const {escena, aplicar} = lugares.includes('estudio') ? crearEstudio() : crearBosque();
    const actores = Object.fromEntries(Object.entries(reparto).map(([nombre, crear]) => [nombre, crear()]));
    escena.add(...Object.values(actores).map((o) => o.grupo));
    return {escena, aplicar, actores};
  };
  const crearSiluetas = () => {
    const luz = crearLuz();
    const escena = new THREE.Scene();
    const cielo = crearCielo(luz);
    escena.add(cielo);
    const usados = new Set(lugares.filter((l) => l !== 'estudio' && !enBosque(l)).map((l) => decorados[l as Lugar]));
    const mar = usados.has('mar') || usados.has('puerto') ? crearMar(luz) : undefined;
    if (mar) escena.add(mar.grupo);
    const tierras = Object.entries(decorados3D).filter(([d]) => usados.has(d as keyof typeof decorados3D)).map(([nombre, crear]) => ({nombre, ...crear(luz)}));
    tierras.forEach((d) => escena.add(d.grupo));
    const actores: Record<string, ReturnType<(typeof figuras)[EnSilueta]>> = {};
    /** Cada figura se construye la primera vez que sale: son caras y casi ninguna escena las usa todas. */
    const asegurar = (nombres: string[]) => nombres.filter((q) => !actores[q]).forEach((q) => escena.add((actores[q] = figuras[q as EnSilueta](luz)).grupo));
    return {escena, luz, cielo, mar, tierras, actores, asegurar};
  };
  const tierra = lugares.some((l) => l === 'estudio' || enBosque(l)) ? crearTierra() : undefined;
  const siluetas = lugares.some((l) => l !== 'estudio' && !enBosque(l)) ? crearSiluetas() : undefined;

  return {
    /** Dibuja un instante; `recuadro` [x, y, ancho, alto] en píxeles limita el dibujo a una parte del canvas. */
    dibujar: (instante: Instante) => {
      const {t, camara: c, baja, recuadro} = instante;
      const [x, y, w, h] = recuadro ?? [0, 0, ancho, alto];
      dibujante.setViewport(x, alto - y - h, w, h);
      dibujante.setScissor(x, alto - y - h, w, h);
      dibujante.setScissorTest(Boolean(recuadro));
      [camara.near, camara.far] = enBosque(instante.lugar) ? [0.1, 60] : [0.3, 900];
      camara.aspect = w / h;
      camara.fov = c.fov;
      camara.position.set(...c.posicion);
      camara.lookAt(...c.mira);
      if (c.ladeo) camara.rotateZ(c.ladeo);
      if (baja) camara.setViewOffset(w, h, 0, -baja * h, w, h);
      camara.updateProjectionMatrix();
      camara.updateMatrixWorld();
      if (!enBosque(instante.lugar)) {
        const {lugar, poses, seg, llama, entra} = instante as Extract<Instante, {lugar: LugarSilueta}>;
        const {escena, luz, cielo, mar, tierras, actores, asegurar} = siluetas!;
        const decorado = decorados[lugar];
        const {Barca} = poses;
        iluminar(luz, lugar, t, Barca ? [Barca.base[0], Barca.base[2], 1.1, 9] : [0, 0, 0, 1], decorado === 'libreria' ? [...LUZ_LAMPARA, llama] : decorado === 'caverna' ? [...LUZ_PARED, 1.5 * tiembla(t)] : [0, 0, 0, 0]);
        luz.uDesfileK.value = poses.Sombras ? 1 : 0;
        cielo.position.copy(camara.position);
        cielo.scale.setScalar(400);
        if (mar) mar.grupo.visible = decorado === 'mar' || decorado === 'puerto';
        if (mar?.grupo.visible) mar.aplicar(t, lugar, camara);
        for (const d of tierras) {
          d.grupo.visible = d.nombre === decorado;
          if (d.grupo.visible) d.aplicar?.({t, seg, fuerza: luz.uFuerza.value, llama, entra, camara});
        }
        asegurar(Object.keys(poses));
        posarTodos(actores, poses, camara);
        dibujante.render(escena, camara); // sin tinta: siluetas
      } else {
        tierra!.aplicar(t, instante.lugar === 'bosqueNoche');
        posarTodos(tierra!.actores, instante.poses as Partial<Record<DelBosque, Pose>>, camara);
        tinta.render(tierra!.escena, camara);
      }
    },
    liberar: () => {
      dibujante.dispose();
      dibujante.forceContextLoss();
    },
  };
};
