import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import type {Camara} from './camaras.ts';
import type {DelBosque} from './guion.ts';
import {crearMundo} from './mundo.ts';
import {marcas, suelo, type Punto} from './mapa.ts';
import {caraNeutra, reposo, type Cara, type Pose} from './poses.ts';

const con = (cambios: Partial<Omit<Pose, 'cara'>>, cara: Partial<Cara> = {}): Pose => ({...reposo, ...cambios, cara: {...caraNeutra, ...cara}});
const camara = (mira: Punto, distancia: number, fov = 26, alza = 0.12): Camara => ({mira, posicion: [mira[0], mira[1] + distancia * alza, mira[2] + distancia], fov});

const cuerpo = camara([0, 0.55, 0], 3.3);
const retrato = camara([0, 0.8, 0], 1.95);
const vuelo = camara([0, 0.12, 0], 1.75);
const miedo = con({orejas: 0.85, aplasta: 0.07, cabeza: [0.08, 0, 0], manos: [[-0.05, 0.02, 0.17], [-0.05, 0.02, 0.17]]}, {ojos: 1.18, cejas: 0.5, pena: 1, sonrisa: -0.7, mirar: [-0.4, 0]});
const alegre = con({manos: [[0.16, 0.13, 0.05], [0.16, 0.13, 0.05]]}, {boca: 0.85, sonrisa: 1, cejas: 0.4});

/** Vistas de cada personaje: dos columnas por tres filas con Zorrito y una fila de tres con Lumi. */
const vistas: {poses: Partial<Record<DelBosque, Pose>>; camara: Camara}[] = [
  {poses: {Zorrito: con({})}, camara: cuerpo},
  {poses: {Zorrito: con({giro: 0.75})}, camara: cuerpo},
  {poses: {Zorrito: con({giro: Math.PI / 2})}, camara: cuerpo},
  {poses: {Zorrito: con({giro: 2.6})}, camara: cuerpo},
  {poses: {Zorrito: miedo}, camara: retrato},
  {poses: {Zorrito: alegre}, camara: retrato},
  {poses: {Lumi: con({})}, camara: vuelo},
  {poses: {Lumi: con({giro: 0.7, manos: [[0.17, 0.12, 0.05], [0.06, -0.12, 0.1]]}, {boca: 0.7, sonrisa: 1})}, camara: vuelo},
];

const enMarca = (m: keyof typeof marcas): Punto => [marcas[m].x, suelo(marcas[m].x, marcas[m].z), marcas[m].z];

/** Para aprobar el aspecto de los personajes antes de animarlos: hoja de vistas o fotograma del puente. */
export const HojaPersonajes: React.FC<{vista: 'hoja' | 'puente'}> = ({vista}) => {
  const {width, height} = useVideoConfig();
  const lienzo = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const mundo = crearMundo(lienzo.current!, width, height, [vista === 'puente' ? 'bosque' : 'estudio']);
    if (vista === 'puente') {
      const p = enMarca('entradaPuente');
      mundo.dibujar({
        t: 1,
        lugar: 'bosque',
        poses: {
          Zorrito: con({base: p, giro: 0.25, cabeza: [-0.08, 0.3, 0.06]}, {sonrisa: 0.7, mirar: [0.6, 0.4]}),
          Lumi: con({base: [0.66, 1.12, -1.35], giro: -0.55, manos: [[0.17, 0.1, 0.05], [0.06, -0.1, 0.1]]}, {boca: 0.6, sonrisa: 1}),
        },
        camara: {mira: [0.16, 0.52, -1.4], posicion: [1.5, 1.45, 3.3], fov: 36},
      });
    } else {
      const [w, h] = [width / 2, height / 4];
      vistas.forEach((v, i) => mundo.dibujar({t: 0, lugar: 'bosque', ...v, recuadro: [(i % 2) * w, Math.floor(i / 2) * h, w, h]}));
    }
    return mundo.liberar;
  }, [vista, width, height]);
  return (
    <AbsoluteFill>
      <canvas ref={lienzo} width={width} height={height} style={{width: '100%', height: '100%'}} />
    </AbsoluteFill>
  );
};
