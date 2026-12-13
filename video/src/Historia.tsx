import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile} from 'remotion';
import {estilo} from './estilo.ts';
import type {PropsHistoria} from './esquema.ts';
import {EscenaImagen} from './componentes/EscenaImagen.tsx';
import {Logo} from './componentes/Logo.tsx';
import {Subtitulos} from './componentes/Subtitulos.tsx';

/** Historia narrada: escenas (imagen + voz + subtítulos) en secuencia, con música de fondo. */
export const Historia: React.FC<PropsHistoria> = ({musica, escenas, cargado}) => {
  if (!cargado) throw new Error('Historia sin datos cargados (calculateMetadata no se ejecutó)');
  let desde = 0;
  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {escenas.map((escena, i) => {
        const {frames, subtitulos} = cargado[i];
        const inicio = desde;
        desde += frames;
        return (
          <Sequence key={i} from={inicio} durationInFrames={frames}>
            <EscenaImagen src={escena.imagen} duracion={frames} />
            <Audio src={staticFile(escena.audio)} />
            <Subtitulos subtitulos={subtitulos} />
          </Sequence>
        );
      })}
      <Audio src={staticFile(musica)} volume={estilo.historia.volumenMusica} loop />
      <Logo />
    </AbsoluteFill>
  );
};
