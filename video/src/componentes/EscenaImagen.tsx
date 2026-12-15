import React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {estilo} from '../estilo.ts';

const h = estilo.narrado;

/**
 * Imagen a pantalla completa con acercamiento lento (Ken Burns). Con `entrada`, aparece desde negro;
 * sin ella, corte seco (los planos dentro de una escena).
 */
export const EscenaImagen: React.FC<{src: string; duracion: number; entrada?: boolean}> = ({src, duracion, entrada = true}) => {
  const frame = useCurrentFrame();
  const escala = interpolate(frame, [0, duracion], [1, 1 + h.zoom]);
  const opacidad = entrada ? interpolate(frame, [0, h.fundidoFrames], [0, 1], {extrapolateRight: 'clamp'}) : 1;
  return (
    <AbsoluteFill style={{opacity: opacidad}}>
      <Img
        src={staticFile(src)}
        style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${escala})`}}
      />
    </AbsoluteFill>
  );
};
