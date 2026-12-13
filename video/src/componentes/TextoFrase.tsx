import React, {useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, useVideoConfig} from 'remotion';
import {estilo} from '../estilo.ts';
import {fuenteLista} from '../fuente.ts';

const t = estilo.texto;

export const estiloBase = (color: string, colorContorno: string): React.CSSProperties => ({
  width: t.anchoCaja,
  fontFamily: estilo.fuente.familia,
  fontWeight: estilo.fuente.peso,
  fontStyle: estilo.fuente.estilo,
  lineHeight: t.interlineado,
  textAlign: 'center',
  color,
  // El stroke CSS va centrado en el borde del glifo: doble grosor + pintar el
  // stroke debajo del relleno = contorno exterior del grosor pedido (como Pillow).
  WebkitTextStroke: `${t.contorno.grosor * 2}px ${colorContorno}`,
  paintOrder: 'stroke fill',
});

const alineacion = {top: 'flex-start', center: 'center', bottom: 'flex-end'} as const;

/** Texto principal con contorno y sombra; reduce el tamaño hasta que todo quepa. */
export const TextoFrase: React.FC<{texto: string}> = ({texto}) => {
  const {width, height} = useVideoConfig();
  const ref = useRef<HTMLDivElement>(null);
  const [tamano, setTamano] = useState<number>(t.tamano);
  const [handle] = useState(() => delayRender('Autoajuste del texto'));

  useLayoutEffect(() => {
    fuenteLista
      .then(() => {
        const el = ref.current!;
        const altoMax = height - 2 * t.margen;
        const cabe = (s: number) => {
          el.style.fontSize = `${s}px`;
          return el.scrollHeight <= altoMax && el.scrollWidth <= width;
        };
        let s: number = t.tamano;
        while (!cabe(s) && s > t.tamanoMin) s = Math.max(t.tamanoMin, s - 4);
        if (!cabe(s)) {
          console.warn(`[aviso] El texto no cabe ni con el tamaño mínimo (${t.tamanoMin}).`);
        }
        setTamano(s);
        continueRender(handle);
      })
      .catch((e) => {
        throw e; // sin fuente no hay render fiel: que falle este video
      });
  }, [texto, width, height, handle]);

  const [dx, dy] = t.sombra.offset;
  return (
    <AbsoluteFill
      style={{
        alignItems: 'center',
        justifyContent: alineacion[t.posicionVertical],
        paddingTop: t.posicionVertical === 'top' ? t.margen : 0,
        paddingBottom: t.posicionVertical === 'bottom' ? t.margen : 0,
      }}
    >
      <div style={{position: 'relative'}}>
        {t.sombra.activada && (
          <div
            style={{
              ...estiloBase(t.sombra.color, t.sombra.color),
              fontSize: tamano,
              position: 'absolute',
              left: dx,
              top: dy,
              opacity: t.sombra.opacidad,
            }}
          >
            {texto}
          </div>
        )}
        <div ref={ref} style={{...estiloBase(t.color, t.contorno.color), fontSize: tamano, position: 'relative'}}>
          {texto}
        </div>
      </div>
    </AbsoluteFill>
  );
};
