import React from 'react';
import type {Caption} from '@remotion/captions';
import {AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig} from 'remotion';
import {estilo} from './estilo.ts';
import type {Canal, EscenaNarrada, PropsNarrado} from './esquema.ts';
import {BandaSonora} from './animada/BandaSonora.tsx';
import {EscenaAnimada} from './animada/EscenaAnimada.tsx';
import {EscenaClip} from './componentes/EscenaClip.tsx';
import {EscenaImagen} from './componentes/EscenaImagen.tsx';
import {EscenaParallax} from './componentes/EscenaParallax.tsx';
import {Logo} from './componentes/Logo.tsx';
import {Luciernagas} from './componentes/Luciernagas.tsx';
import {Subtitulos} from './componentes/Subtitulos.tsx';
import {Tarjeta} from './componentes/Tarjeta.tsx';
import {cortesDe} from './planos.ts';

type Animacion = PropsNarrado['animacion'];

/**
 * Una imagen con su animación; `entrada` = aparece desde negro (inicio de escena) o corte seco (plano).
 * En modo video, su clip; si el clip no se pudo generar, la imagen con zoom.
 */
export const Imagen: React.FC<{
  src: string;
  profundidad?: string;
  video?: string;
  ritmo?: number;
  frames: number;
  animacion: Animacion;
  indice: number;
  entrada: boolean;
  canal: Canal;
}> = ({src, profundidad, video, ritmo, frames, animacion, indice, entrada, canal}) =>
  animacion === 'video' && video ? (
    <EscenaClip src={video} ritmo={ritmo} entrada={entrada} />
  ) : animacion === 'parallax' ? (
    <EscenaParallax src={src} profundidad={profundidad} duracion={frames} indice={indice} entrada={entrada} canal={canal} />
  ) : (
    <EscenaImagen src={src} duracion={frames} entrada={entrada} />
  );

const Visual: React.FC<{escena: EscenaNarrada; frames: number; subtitulos: Caption[]; animacion: Animacion; indice: number; canal: Canal}> = ({
  escena,
  frames,
  subtitulos,
  animacion,
  indice,
  canal,
}) => {
  const {fps} = useVideoConfig();
  if (escena.tomas) return <EscenaAnimada tomas={escena.tomas} subtitulos={subtitulos} frames={frames} indice={indice} />;
  if (escena.tipo === 'imagen') {
    // planos: el primero desde el inicio y cada uno de los demás al decir la voz su `desde`
    const planos = [{imagen: escena.imagen!, profundidad: escena.profundidad, video: escena.video, ritmo: escena.ritmo}, ...(escena.planos ?? [])];
    const cortes = [0, ...cortesDe((escena.planos ?? []).map((p) => p.desde), subtitulos, fps, frames, estilo.narrado.planos.adelantoMs), frames];
    return (
      <>
        {planos.map((p, k) => (
          <Sequence key={k} from={cortes[k]} durationInFrames={cortes[k + 1] - cortes[k]}>
            {/* `indice` es el número del primer plano de la escena en todo el video: dos planos seguidos nunca se mueven igual */}
            <Imagen src={p.imagen} profundidad={p.profundidad} video={p.video} ritmo={p.ritmo} frames={cortes[k + 1] - cortes[k]} animacion={animacion} indice={indice + k} entrada={k === 0} canal={canal} />
          </Sequence>
        ))}
      </>
    );
  }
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
export const Narrado: React.FC<PropsNarrado> = ({musica, animacion, canal, sonidos, escenas, cargado, musicaFrames}) => {
  if (!cargado || !musicaFrames) throw new Error('Video narrado sin datos cargados (calculateMetadata no se ejecutó)');
  let desde = 0;
  let plano = 0; // planos contados en todo el video: cada uno toma el movimiento siguiente del ciclo
  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {escenas.map((escena, i) => {
        const {frames, subtitulos} = cargado[i];
        const inicio = desde;
        desde += frames;
        const primerPlano = plano;
        plano += escena.tomas?.length ?? 1 + (escena.planos?.length ?? 0);
        return (
          <Sequence key={i} from={inicio} durationInFrames={frames}>
            <Visual escena={escena} frames={frames} subtitulos={subtitulos} animacion={animacion} indice={primerPlano} canal={canal} />
            {escena.tipo === 'imagen' && escena.ambiente === 'luciernagas' && <Luciernagas semilla={i} />}
            <Audio src={staticFile(escena.audio)} />
            {escena.sfx && <Audio src={staticFile(escena.sfx)} volume={estilo.narrado.sfx.volumen} />}
            {/* en las tarjetas el texto ya está en pantalla */}
            {escena.tipo === 'imagen' && <Subtitulos subtitulos={subtitulos} canal={canal} />}
          </Sequence>
        );
      })}
      {sonidos && <BandaSonora escenas={escenas} cargado={cargado} archivos={sonidos} />}
      <Musica pistas={musica} frames={musicaFrames} />
      <Logo canal={canal} />
    </AbsoluteFill>
  );
};
