import React, {useLayoutEffect, useMemo, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {createTikTokStyleCaptions, type Caption} from '@remotion/captions';
import {estilo} from '../estilo.ts';
import {estiloBase} from './TextoFrase.tsx';
import {unirFrases} from '../frases.ts';
import type {Canal} from '../esquema.ts';

const s = estilo.subtitulos;
const [dx, dy] = estilo.texto.sombra.offset;

/** Subtítulos por página con la palabra actual resaltada. Tiempos relativos a la escena. */
export const Subtitulos: React.FC<{subtitulos: Caption[]; canal: Canal}> = ({subtitulos, canal}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const medidas = width > height ? s.horizontal : s;
  const pages = useMemo(() => {
    // Agrupar por frase: una página nunca mezcla el final de una frase con el inicio de la siguiente.
    const frases: Caption[][] = [[]];
    for (const c of unirFrases(subtitulos, [estilo.canales[canal].nombre])) {
      frases[frases.length - 1].push(c);
      if (/[.!?…]["'»”)]*$/.test(c.text)) frases.push([]);
    }
    const p = frases
      .filter((f) => f.length > 0)
      .flatMap((f) => createTikTokStyleCaptions({captions: f, combineTokensWithinMilliseconds: s.agruparMs}).pages);
    // La última página de cada frase sigue visible durante la pausa, hasta la siguiente.
    return p.map((pag, i) => (i + 1 < p.length ? {...pag, durationMs: p[i + 1].startMs - pag.startMs} : pag));
  }, [subtitulos, canal]);

  const ms = (frame / fps) * 1000;
  const pagina = pages.find((p) => ms >= p.startMs && ms < p.startMs + p.durationMs);

  // Revisión: una página con demasiadas líneas tapa la imagen. render.ts recoge este aviso para el informe.
  const caja = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!caja.current || !pagina) return;
    const lineas = Math.round(caja.current.offsetHeight / (s.tamano * estilo.texto.interlineado));
    if (lineas > estilo.revision.maxLineasSubtitulo) {
      console.warn(`[aviso] Subtítulo de ${lineas} líneas (máx. ${estilo.revision.maxLineasSubtitulo}): "${pagina.text.trim()}"`);
    }
  }, [pagina?.startMs]);
  if (!pagina) return null;

  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: medidas.margenInferior}}>
      <div
        ref={caja}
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
