import React from 'react';
import {Composition, staticFile, type CalculateMetadataFunction} from 'remotion';
import {parseMedia} from '@remotion/media-parser';
import type {Caption} from '@remotion/captions';
import {estilo} from './estilo.ts';
import {esquemaNarrado, esquemaReel, type PropsNarrado, type PropsReel} from './esquema.ts';
import {Narrado} from './Narrado.tsx';
import {Reel} from './Reel.tsx';
import {HojaPersonajes} from './animada/HojaPersonajes.tsx';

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

// Duración fija del guion (estilo.reel.duracion por defecto): ya no hay un video de fondo que la limite.
const calcularReel: CalculateMetadataFunction<PropsReel> = async ({props}) => ({durationInFrames: Math.round(props.duracion * fps)});

// Cada escena dura lo que su voz + una pausa; los subtítulos se cargan aquí para no pedirlos por fotograma.
const calcularNarrado: CalculateMetadataFunction<PropsNarrado> = async ({props}) => {
  const cargado = await Promise.all(
    props.escenas.map(async (e) => {
      const [segundos, respuesta] = await Promise.all([duracionSegundos(e.audio), fetch(url(e.subtitulos))]);
      if (!respuesta.ok) throw new Error(`No se encontraron los subtítulos ${e.subtitulos}`);
      const subtitulos = (await respuesta.json()) as Caption[];
      return {frames: Math.ceil((segundos + estilo.narrado.pausaMs / 1000) * fps), subtitulos};
    }),
  );
  const musicaFrames = await Promise.all(props.musica.map(async (m) => Math.floor((await duracionSegundos(m)) * fps)));
  return {durationInFrames: cargado.reduce((suma, c) => suma + c.frames, 0), props: {...props, cargado, musicaFrames}};
};

const comun = {width: estilo.video.ancho, height: estilo.video.alto, fps};

// Archivos de ejemplo para el Studio (en el render, estilo.* apunta a carpetas que resuelve render.ts).
const musicaEjemplo = 'musica/musica.mp3';

// Props de ejemplo para el Studio: generadas por npm run render -- ../guiones/prueba-historia.json
// shortcut: los nombres llevan el hash del prompt; si cambian los prompts de prueba-historia.json, actualizarlos aquí.
const imagenesEjemplo = ['01_b1d58d4be0', '02_4d90a342ea', '03_24ed4e3516'];
const ejemploNarrado: PropsNarrado = {
  musica: [musicaEjemplo],
  canal: 'entrelineas', // o 'lumi': logo y nombre del canal infantil
  animacion: 'zoom', // cámbialo a 'parallax' en el Studio para ver el efecto (sin mapa: cámara sin capas)
  escenas: [1, 2, 3].map((n) => ({
    tipo: 'imagen' as const,
    imagen: `escenas/prueba-escultor/${imagenesEjemplo[n - 1]}.jpg`,
    audio: `generado/prueba-escultor_es/0${n}.mp3`,
    subtitulos: `generado/prueba-escultor_es/0${n}.json`,
  })),
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Reel"
      component={Reel}
      schema={esquemaReel}
      calculateMetadata={calcularReel}
      {...comun}
      durationInFrames={estilo.reel.duracion * fps}
      defaultProps={{
        texto: 'No puedes controlar todo lo que ocurre en tu vida, pero siempre puedes controlar cómo respondes.',
        imagenes: imagenesEjemplo.slice(0, 2).map((n) => ({imagen: `escenas/prueba-escultor/${n}.jpg`})),
        musica: musicaEjemplo,
        duracion: estilo.reel.duracion,
        canal: 'entrelineas',
        animacion: 'zoom',
      }}
    />
    {/* historias y resúmenes verticales (Shorts/Reels/TikTok) */}
    <Composition
      id="Narrado"
      component={Narrado}
      schema={esquemaNarrado}
      calculateMetadata={calcularNarrado}
      {...comun}
      durationInFrames={fps} // lo reemplaza calcularNarrado
      defaultProps={ejemploNarrado}
    />
    {/* resúmenes horizontales (YouTube) */}
    <Composition
      id="NarradoHorizontal"
      component={Narrado}
      schema={esquemaNarrado}
      calculateMetadata={calcularNarrado}
      width={estilo.video.alto}
      height={estilo.video.ancho}
      fps={fps}
      durationInFrames={fps}
      defaultProps={ejemploNarrado}
    />
    {/* aspecto de los personajes 3D: npx remotion still Personajes hoja.png --gl=angle */}
    <Composition id="Personajes" component={HojaPersonajes} {...comun} durationInFrames={1} defaultProps={{vista: 'hoja' as 'hoja' | 'puente'}} />
  </>
);
