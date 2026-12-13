import React from 'react';
import {Composition, staticFile, type CalculateMetadataFunction} from 'remotion';
import {parseMedia} from '@remotion/media-parser';
import type {Caption} from '@remotion/captions';
import {estilo} from './estilo.ts';
import {esquemaHistoria, esquemaReel, type PropsHistoria, type PropsReel} from './esquema.ts';
import {Historia} from './Historia.tsx';
import {Reel} from './Reel.tsx';

const url = (ruta: string) => new URL(staticFile(ruta), window.location.origin).toString();

const duracionSegundos = async (ruta: string) => {
  const {slowDurationInSeconds} = await parseMedia({
    src: url(ruta),
    fields: {slowDurationInSeconds: true},
    acknowledgeRemotionLicense: true,
  });
  return slowDurationInSeconds;
};

const {fps} = estilo.video;

// Duración = min(duracionMax, duración del fondo), igual que el pipeline anterior.
const calcularReel: CalculateMetadataFunction<PropsReel> = async ({props}) => {
  const segundos = Math.min(props.duracionMax, await duracionSegundos(props.fondo));
  return {durationInFrames: Math.floor(segundos * fps)};
};

// Cada escena dura lo que su voz + una pausa; los subtítulos se cargan aquí para no pedirlos por fotograma.
const calcularHistoria: CalculateMetadataFunction<PropsHistoria> = async ({props}) => {
  const cargado = await Promise.all(
    props.escenas.map(async (e) => {
      const [segundos, respuesta] = await Promise.all([duracionSegundos(e.audio), fetch(url(e.subtitulos))]);
      if (!respuesta.ok) throw new Error(`No se encontraron los subtítulos ${e.subtitulos}`);
      const subtitulos = (await respuesta.json()) as Caption[];
      return {frames: Math.ceil((segundos + estilo.historia.pausaMs / 1000) * fps), subtitulos};
    }),
  );
  return {durationInFrames: cargado.reduce((suma, c) => suma + c.frames, 0), props: {...props, cargado}};
};

const comun = {width: estilo.video.ancho, height: estilo.video.alto, fps};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Reel"
      component={Reel}
      schema={esquemaReel}
      calculateMetadata={calcularReel}
      {...comun}
      durationInFrames={estilo.reel.duracionMax * fps}
      defaultProps={{
        texto: 'No puedes controlar todo lo que ocurre en tu vida, pero siempre puedes controlar cómo respondes.',
        fondo: estilo.reel.fondo,
        musica: estilo.reel.musica,
        duracionMax: estilo.reel.duracionMax,
      }}
    />
    <Composition
      id="Historia"
      component={Historia}
      schema={esquemaHistoria}
      calculateMetadata={calcularHistoria}
      {...comun}
      durationInFrames={fps} // lo reemplaza calcularHistoria
      defaultProps={{
        // generado por: npm run render -- ../guiones/prueba-historia.json
        musica: estilo.historia.musica,
        escenas: [1, 2, 3].map((n) => ({
          imagen: `escenas/prueba/0${n}.jpg`,
          audio: `generado/prueba-escultor_es/0${n}.mp3`,
          subtitulos: `generado/prueba-escultor_es/0${n}.json`,
        })),
      }}
    />
  </>
);
