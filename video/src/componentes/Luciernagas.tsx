import React from 'react';
import {AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig} from 'remotion';
import {estilo} from '../estilo.ts';

const entre = (semilla: string, [min, max]: readonly [number, number]) => min + random(semilla) * (max - min);

/**
 * Luciérnagas que flotan y laten sobre la imagen. Todo sale del fotograma y de `semilla` (random de Remotion),
 * así que cada fotograma se dibuja igual aunque Remotion los renderice sueltos y en paralelo.
 */
export const Luciernagas: React.FC<{semilla: number}> = ({semilla}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const {cantidad, tamano, halo, color, deriva, periodoSegundos, entradaFrames} = estilo.narrado.ambiente.luciernagas;
  const lado = Math.min(width, height);
  const t = frame / fps;
  const entrada = interpolate(frame, [0, entradaFrames], [0, 1], {extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {Array.from({length: cantidad}, (_, i) => {
        const s = `luciernaga-${semilla}-${i}`;
        const periodo = entre(`${s}-periodo`, periodoSegundos);
        const fase = random(`${s}-fase`) * Math.PI * 2;
        // vaivén lento en x e y con periodos distintos (trayectoria tipo Lissajous) y latido de brillo más rápido
        const x = random(`${s}-x`) * width + Math.sin((2 * Math.PI * t) / periodo + fase) * deriva * lado;
        const y = random(`${s}-y`) * height + Math.cos((2 * Math.PI * t) / (periodo * 1.37) + fase * 2) * deriva * lado;
        const latido = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / (periodo * 0.45) + fase * 3);
        const brillo = entrada * (0.25 + 0.75 * latido * latido);
        const diametro = entre(`${s}-tamano`, tamano) * lado * halo;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x - diametro / 2,
              top: y - diametro / 2,
              width: diametro,
              height: diametro,
              borderRadius: '50%',
              opacity: brillo,
              // núcleo casi blanco y halo del color que se desvanece; sin mezcla 'screen', que en fondos claros las borra
              background: `radial-gradient(circle, rgba(255,252,225,1) 0%, rgba(${color},1) ${100 / halo / 2}%, rgba(${color},0.45) ${100 / halo}%, rgba(${color},0) 50%)`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
