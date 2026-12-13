import React from 'react';
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {estilo} from '../estilo.ts';
import {estiloBase} from './TextoFrase.tsx';

const c = estilo.tarjetas;

/** Tarjeta de portada (con imagen del libro opcional) o de título de capítulo. */
export const Tarjeta: React.FC<{titulo: string; subtitulo?: string; portada?: string}> = ({
  titulo,
  subtitulo,
  portada,
}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const entrada = spring({frame, fps, config: {damping: 200}});
  const opacidad = interpolate(frame, [0, estilo.narrado.fundidoFrames], [0, 1], {extrapolateRight: 'clamp'});
  const ladoCorto = Math.min(width, height);
  const horizontal = width > height;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: c.fondo,
        opacity: opacidad,
        flexDirection: horizontal ? 'row' : 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 60,
        padding: 80,
      }}
    >
      {portada && (
        <Img
          src={staticFile(portada)}
          style={{
            // solo límites: la caja se ajusta a la imagen y la sombra no deja bordes vacíos
            maxWidth: ladoCorto * c.anchoPortada,
            maxHeight: horizontal ? '80%' : '55%',
            boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
            transform: `scale(${0.9 + 0.1 * entrada})`,
          }}
        />
      )}
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24, translate: `0 ${(1 - entrada) * 40}px`}}>
        {subtitulo && (
          <div style={{...estiloBase(c.colorAcento, estilo.texto.contorno.color), width: 'auto', fontSize: c.tamanoSubtitulo}}>
            {subtitulo}
          </div>
        )}
        <div
          style={{
            ...estiloBase(estilo.texto.color, estilo.texto.contorno.color),
            width: horizontal && portada ? width * 0.45 : Math.min(estilo.texto.anchoCaja, width - 160),
            fontSize: c.tamanoTitulo,
            textWrap: 'balance', // evita una palabra sola en la última línea
          }}
        >
          {titulo}
        </div>
      </div>
    </AbsoluteFill>
  );
};
