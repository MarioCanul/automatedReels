import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig} from 'remotion';
import {estilo} from './estilo.ts';
import type {EscenaNarrada, PropsNarrado} from './esquema.ts';
import {EscenaImagen} from './componentes/EscenaImagen.tsx';
import {EscenaParallax} from './componentes/EscenaParallax.tsx';
import {Logo} from './componentes/Logo.tsx';
import {Subtitulos} from './componentes/Subtitulos.tsx';
import {Tarjeta} from './componentes/Tarjeta.tsx';

const Visual: React.FC<{escena: EscenaNarrada; frames: number; animacion: PropsNarrado['animacion']; indice: number}> = ({
  escena,
  frames,
  animacion,
  indice,
}) => {
  if (escena.tipo === 'imagen' && animacion === 'parallax') {
    return <EscenaParallax src={escena.imagen!} profundidad={escena.profundidad} duracion={frames} indice={indice} />;
  }
  if (escena.tipo === 'imagen') return <EscenaImagen src={escena.imagen!} duracion={frames} />;
  return <Tarjeta titulo={escena.titulo ?? ''} subtitulo={escena.subtitulo} portada={escena.imagen} />;
};

/** Pistas encadenadas en ciclo hasta cubrir el video, con fundido cruzado entre una y la siguiente. */
const Musica: React.FC<{pistas: string[]; frames: number[]}> = ({pistas, frames}) => {
  const {durationInFrames} = useVideoConfig();
  const {volumenMusica, fundidoMusicaFrames} = estilo.narrado;
  const tramos = [];
  for (let i = 0, desde = 0; desde < durationInFrames; i++) {
    const largo = frames[i % pistas.length];
    if (largo < 2) throw new Error(`La pista ${pistas[i % pistas.length]} es demasiado corta`);
    const fundido = Math.min(fundidoMusicaFrames, Math.floor(largo / 2));
    tramos.push({src: pistas[i % pistas.length], desde, largo, fundido});
    desde += largo - fundido;
  }
  return (
    <>
      {tramos.map(({src, desde, largo, fundido}, i) => (
        <Sequence key={i} from={desde} durationInFrames={largo} layout="none">
          <Audio src={staticFile(src)} volume={(f) => volumenMusica * Math.min(1, f / fundido, (largo - f) / fundido)} />
        </Sequence>
      ))}
    </>
  );
};

/** Historias y resúmenes: escenas con voz (imagen, portada o capítulo) en secuencia, con música de fondo. */
export const Narrado: React.FC<PropsNarrado> = ({musica, animacion, escenas, cargado, musicaFrames}) => {
  if (!cargado || !musicaFrames) throw new Error('Video narrado sin datos cargados (calculateMetadata no se ejecutó)');
  let desde = 0;
  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {escenas.map((escena, i) => {
        const {frames, subtitulos} = cargado[i];
        const inicio = desde;
        desde += frames;
        return (
          <Sequence key={i} from={inicio} durationInFrames={frames}>
            <Visual escena={escena} frames={frames} animacion={animacion} indice={i} />
            <Audio src={staticFile(escena.audio)} />
            {escena.sfx && <Audio src={staticFile(escena.sfx)} volume={estilo.narrado.sfx.volumen} />}
            {/* en las tarjetas el texto ya está en pantalla */}
            {escena.tipo === 'imagen' && <Subtitulos subtitulos={subtitulos} />}
          </Sequence>
        );
      })}
      <Musica pistas={musica} frames={musicaFrames} />
      <Logo />
    </AbsoluteFill>
  );
};
