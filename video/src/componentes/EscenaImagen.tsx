import React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {estilo} from '../estilo.ts';

const h = estilo.historia;

/** Imagen a pantalla completa con acercamiento lento (Ken Burns) y entrada desde negro. */
export const EscenaImagen: React.FC<{src: string; duracion: number}> = ({src, duracion}) => {
  const frame = useCurrentFrame();
  const escala = interpolate(frame, [0, duracion], [1, 1 + h.zoom]);
  const opacidad = interpolate(frame, [0, h.fundidoFrames], [0, 1], {extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{opacity: opacidad}}>
      <Img
        src={staticFile(src)}
        style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${escala})`}}
      />
    </AbsoluteFill>
  );
};
