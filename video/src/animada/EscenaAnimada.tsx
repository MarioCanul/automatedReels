import type {Caption} from '@remotion/captions';
import React, {useLayoutEffect, useMemo, useRef} from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {estilo} from '../estilo.ts';
import {camaraDe, camaraContraluz} from './camaras.ts';
import {cortesTomas, enBosque, palabrasEn, type Toma} from './guion.ts';
import {crearMundo} from './mundo.ts';
import {bocaDe, posarToma} from './poses.ts';
import {posarContraluz} from './posesMar.ts';
import {llamaDe} from './posesTierra.ts';

const h = estilo.narrado;

/**
 * Escena del modo animada: un solo mundo 3D y una cámara que cambia de toma cuando la voz dice su `desde`.
 * Sin voz (`subtitulos` vacío: un reel), las tomas se reparten el tiempo a partes iguales. `indice` es el número de su
 * primera toma en todo el video y `baja`, lo que baja la escena en el cuadro (mundo.ts).
 */
export const EscenaAnimada: React.FC<{tomas: Toma[]; subtitulos: Caption[]; frames: number; indice: number; baja?: number}> = ({tomas, subtitulos, frames, indice, baja}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const lienzo = useRef<HTMLCanvasElement>(null);
  const mundo = useRef<ReturnType<typeof crearMundo> | null>(null);
  const cortes = useMemo(() => cortesTomas(tomas, subtitulos, fps, frames), [tomas, subtitulos, fps, frames]);

  useLayoutEffect(() => {
    mundo.current = crearMundo(lienzo.current!, width, height, tomas.map((t) => t.lugar ?? 'bosque'));
    return () => mundo.current?.liberar();
  }, [width, height, tomas]);

  useLayoutEffect(() => {
    const k = cortes.slice(0, -1).filter((c) => c <= frame).length - 1;
    const toma = tomas[k];
    const u = (frame - cortes[k]) / (cortes[k + 1] - cortes[k]);
    const {lugar} = toma;
    if (!enBosque(lugar)) {
      // el agua a saltos parecería un fallo: en el mar todo se dibuja en cada fotograma
      const [seg, t] = [(frame - cortes[k]) / fps, frame / fps];
      const zenon = toma.acciones.find((a) => a.quien === 'Zenon');
      mundo.current!.dibujar({t, seg, lugar, baja, llama: llamaDe(zenon, seg), entra: zenon?.hace === 'caminar', poses: posarContraluz(toma, seg, t, palabrasEn(subtitulos, cortes[k], cortes[k + 1], fps)), camara: camaraContraluz(toma, u, seg, t, width / height)});
      return;
    }
    const {fotogramasPorDibujo: n} = h.animada;
    // el dibujo cambia cada n fotogramas, contados desde el corte; la cámara, en todos
    const dibujo = cortes[k] + Math.floor((frame - cortes[k]) / n) * n;
    mundo.current!.dibujar({
      t: dibujo / fps,
      lugar: lugar ?? 'bosque',
      baja,
      poses: posarToma(toma, (dibujo - cortes[k]) / fps, bocaDe(subtitulos, (dibujo / fps) * 1000), palabrasEn(subtitulos, cortes[k], cortes[k + 1], fps)),
      camara: camaraDe(toma, u, indice + k, width / height),
    });
  }, [frame, fps, frames, width, height, cortes, tomas, subtitulos, indice, baja]);

  // solo el video entra desde negro, y el mar ni eso: la tormenta es el gancho. Entre escenas, corte seco, como en un corto
  const directo = indice > 0 || !enBosque(tomas[0].lugar);
  return (
    <AbsoluteFill style={{opacity: directo ? 1 : interpolate(frame, [0, h.fundidoFrames], [0, 1], {extrapolateRight: 'clamp'})}}>
      <canvas ref={lienzo} width={width} height={height} style={{width: '100%', height: '100%'}} />
    </AbsoluteFill>
  );
};
