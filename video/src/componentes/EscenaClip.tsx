import React from 'react';
import {AbsoluteFill, interpolate, OffthreadVideo, staticFile, useCurrentFrame} from 'remotion';
import {estilo} from '../estilo.ts';

/**
 * Clip de video IA a pantalla completa (modo "animacion": "video"), sin su sonido: la voz y la música las pone el
 * video. `ritmo` < 1 lo ralentiza cuando el plano dura más que el clip. Con `entrada`, aparece desde negro como
 * EscenaImagen; sin ella, corte seco (los planos dentro de una escena).
 */
export const EscenaClip: React.FC<{src: string; ritmo?: number; entrada?: boolean}> = ({src, ritmo = 1, entrada = true}) => {
  const frame = useCurrentFrame();
  const opacidad = entrada ? interpolate(frame, [0, estilo.narrado.fundidoFrames], [0, 1], {extrapolateRight: 'clamp'}) : 1;
  return (
    <AbsoluteFill style={{opacity: opacidad}}>
      <OffthreadVideo src={staticFile(src)} muted playbackRate={ritmo} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
    </AbsoluteFill>
  );
};
