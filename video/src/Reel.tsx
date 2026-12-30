import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig} from 'remotion';
import type {PropsReel} from './esquema.ts';
import {Logo} from './componentes/Logo.tsx';
import {TextoFrase} from './componentes/TextoFrase.tsx';
import {Imagen} from './Narrado.tsx';

/** Reel de frase: imágenes que evocan la frase (corte seco a partes iguales) + música + texto + logo. */
export const Reel: React.FC<PropsReel> = ({texto, imagenes, musica, animacion, canal}) => {
  const {durationInFrames} = useVideoConfig();
  const cortes = imagenes.map((_, k) => Math.round((k * durationInFrames) / imagenes.length));
  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {imagenes.map((im, k) => {
        const frames = (cortes[k + 1] ?? durationInFrames) - cortes[k];
        return (
          <Sequence key={k} from={cortes[k]} durationInFrames={frames}>
            {/* la primera aparece desde negro; el movimiento de cámara cambia en cada imagen */}
            <Imagen src={im.imagen} profundidad={im.profundidad} video={im.video} ritmo={im.ritmo} frames={frames} animacion={animacion} indice={k} entrada={k === 0} canal={canal} />
          </Sequence>
        );
      })}
      <Audio src={staticFile(musica)} />
      <TextoFrase texto={texto} />
      <Logo canal={canal} />
    </AbsoluteFill>
  );
};
