import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {createTikTokStyleCaptions, type Caption} from '@remotion/captions';
import {estilo} from '../estilo.ts';
import {estiloBase} from './TextoFrase.tsx';

const s = estilo.subtitulos;
const [dx, dy] = estilo.texto.sombra.offset;

/** Subtítulos por página con la palabra actual resaltada. Tiempos relativos a la escena. */
export const Subtitulos: React.FC<{subtitulos: Caption[]}> = ({subtitulos}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const medidas = width > height ? s.horizontal : s;
  const {pages} = useMemo(
    () => createTikTokStyleCaptions({captions: subtitulos, combineTokensWithinMilliseconds: s.agruparMs}),
    [subtitulos],
  );

  const ms = (frame / fps) * 1000;
  const pagina = pages.find((p) => ms >= p.startMs && ms < p.startMs + p.durationMs);
  if (!pagina) return null;

  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: medidas.margenInferior}}>
      <div
        style={{
          ...estiloBase(s.color, estilo.texto.contorno.color),
          width: medidas.anchoCaja,
          fontSize: s.tamano,
          whiteSpace: 'pre-wrap', // los tokens traen el espacio delante
          textShadow: `${dx}px ${dy}px 0 rgba(0,0,0,${estilo.texto.sombra.opacidad})`,
        }}
      >
        {pagina.tokens.map((t, i) => (
          <span key={i} style={{color: ms >= t.fromMs && ms < t.toMs ? s.colorActivo : s.color}}>
            {t.text}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
