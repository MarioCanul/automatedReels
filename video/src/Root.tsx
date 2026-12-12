import React from 'react';
import {Composition, staticFile, type CalculateMetadataFunction} from 'remotion';
import {parseMedia} from '@remotion/media-parser';
import {estilo} from './estilo.ts';
import {esquemaReel, type PropsReel} from './esquema.ts';
import {Reel} from './Reel.tsx';

// Duración = min(duracionMax, duración del fondo), igual que el pipeline anterior.
const calcularReel: CalculateMetadataFunction<PropsReel> = async ({props}) => {
  const {slowDurationInSeconds} = await parseMedia({
    src: new URL(staticFile(props.fondo), window.location.origin).toString(),
    fields: {slowDurationInSeconds: true},
    acknowledgeRemotionLicense: true,
  });
  const segundos = Math.min(props.duracionMax, slowDurationInSeconds);
  return {durationInFrames: Math.floor(segundos * estilo.video.fps)};
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Reel"
    component={Reel}
    schema={esquemaReel}
    calculateMetadata={calcularReel}
    width={estilo.video.ancho}
    height={estilo.video.alto}
    fps={estilo.video.fps}
    durationInFrames={estilo.reel.duracionMax * estilo.video.fps}
    defaultProps={{
      texto: 'No puedes controlar todo lo que ocurre en tu vida, pero siempre puedes controlar cómo respondes.',
      fondo: estilo.reel.fondo,
      musica: estilo.reel.musica,
      duracionMax: estilo.reel.duracionMax,
    }}
  />
);
