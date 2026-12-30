import React from 'react';
import {Img, staticFile, useVideoConfig} from 'remotion';
import {estilo} from '../estilo.ts';
import type {Canal} from '../esquema.ts';

const l = estilo.logo;

/** Logo del canal (marca de agua) en la esquina configurada. */
export const Logo: React.FC<{canal: Canal}> = ({canal}) => {
  const {width, height} = useVideoConfig();
  if (!l.activado) return null;
  const [vertical, horizontal] = l.posicion.split('-') as ['top' | 'bottom', 'left' | 'right'];
  const zonaSegura = height > width ? l.zonaSeguraVertical : 0;
  return (
    <Img
      src={staticFile(estilo.canales[canal].logo)}
      style={{
        position: 'absolute',
        width: Math.min(width, height) * l.escala, // lado corto: mismo tamaño en 9:16 y 16:9
        [vertical]: l.margen + zonaSegura,
        [horizontal]: l.margen,
        opacity: l.opacidad,
      }}
    />
  );
};
