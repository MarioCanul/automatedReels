import type {Caption} from '@remotion/captions';
import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig} from 'remotion';
import {BandaSonora} from './animada/BandaSonora.tsx';
import {EscenaAnimada} from './animada/EscenaAnimada.tsx';
import type {PropsReel} from './esquema.ts';
import {estilo} from './estilo.ts';
import {EscenaParallax} from './componentes/EscenaParallax.tsx';
import {Logo} from './componentes/Logo.tsx';
import {TextoFrase} from './componentes/TextoFrase.tsx';

const sinVoz: Caption[] = [];

/** Reel de frase: tomas animadas o imágenes que evocan la frase (corte seco a partes iguales) + música + texto + logo. */
export const Reel: React.FC<PropsReel> = ({texto, tomas, sonidos, imagenes, musica, canal}) => {
  const {durationInFrames} = useVideoConfig();
  const sonora = useMemo(() => ({escenas: [{tomas}], cargado: [{frames: durationInFrames, subtitulos: sinVoz}]}), [tomas, durationInFrames]);
  const cortes = imagenes.map((_, k) => Math.round((k * durationInFrames) / imagenes.length));
  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {tomas && <EscenaAnimada tomas={tomas} subtitulos={sinVoz} frames={durationInFrames} indice={0} baja={estilo.reel.bajaEscena} />}
      {tomas && sonidos && <BandaSonora {...sonora} archivos={sonidos} />}
      {imagenes.map((im, k) => {
        const frames = (cortes[k + 1] ?? durationInFrames) - cortes[k];
        return (
          <Sequence key={k} from={cortes[k]} durationInFrames={frames}>
            {/* la primera aparece desde negro; el movimiento de cámara cambia en cada imagen */}
            <EscenaParallax src={im.imagen} profundidad={im.profundidad} duracion={frames} indice={k} entrada={k === 0} canal={canal} />
          </Sequence>
        );
      })}
      <Audio src={staticFile(musica)} />
      <TextoFrase texto={texto} />
      <Logo canal={canal} />
    </AbsoluteFill>
  );
};
