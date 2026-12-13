import React from 'react';
import {AbsoluteFill, Audio, OffthreadVideo, staticFile} from 'remotion';
import type {PropsReel} from './esquema.ts';
import {Logo} from './componentes/Logo.tsx';
import {TextoFrase} from './componentes/TextoFrase.tsx';

/** Reel de frase: fondo de video + música + texto + logo. */
export const Reel: React.FC<PropsReel> = ({texto, fondo, musica}) => (
  <AbsoluteFill style={{backgroundColor: 'black'}}>
    {/* cover = escalar por alto y recortar centrado, como el pipeline anterior */}
    <OffthreadVideo src={staticFile(fondo)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />
    <Audio src={staticFile(musica)} />
    <TextoFrase texto={texto} />
    <Logo />
  </AbsoluteFill>
);
