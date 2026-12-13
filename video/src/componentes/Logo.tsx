import React from 'react';
import {Img, staticFile, useVideoConfig} from 'remotion';
import {estilo} from '../estilo.ts';

const l = estilo.logo;

/** Logo / marca de agua en la esquina configurada. */
export const Logo: React.FC = () => {
  const {width, height} = useVideoConfig();
  if (!l.activado) return null;
  const [vertical, horizontal] = l.posicion.split('-') as ['top' | 'bottom', 'left' | 'right'];
  return (
    <Img
      src={staticFile(l.archivo)}
      style={{
        position: 'absolute',
        width: Math.min(width, height) * l.escala, // lado corto: mismo tamaño en 9:16 y 16:9
        [vertical]: l.margen,
        [horizontal]: l.margen,
        opacity: l.opacidad,
      }}
    />
  );
};
