import React, {useMemo} from 'react';
import type {Caption} from '@remotion/captions';
import {Audio, interpolate, random, Sequence, staticFile, useVideoConfig} from 'remotion';
import {estilo} from '../estilo.ts';
import {cortesTomas, palabrasEn, type Toma} from './guion.ts';
import {fondoDe, sonidosDe, truenosDe, type Golpe, type Sonido} from './sonidos.ts';

const {volumen} = estilo.narrado.animada.sonidos;

/** Sonidos del modo animada en todo el video: el fondo de cada lugar (arroyo, temporal, mar en calma) y cada golpe en su fotograma. */
export const BandaSonora: React.FC<{escenas: {tomas?: Toma[]}[]; cargado: {frames: number; subtitulos: Caption[]}[]; archivos: Partial<Record<Sonido, string[]>>}> = ({escenas, cargado, archivos}) => {
  const {fps} = useVideoConfig();
  const {golpes, fondo} = useMemo(() => {
    const golpes: (Golpe & {frame: number; src: string})[] = [];
    const fondo: {frame: number; sonido?: Sonido; nivel: number}[] = [];
    const ultimo: Partial<Record<Sonido, number>> = {};
    let inicio = 0;
    escenas.forEach(({tomas = []}, i) => {
      const {frames, subtitulos} = cargado[i];
      const cortes = cortesTomas(tomas, subtitulos, fps, frames);
      if (!tomas.length) fondo.push({frame: inicio, nivel: 0}); // portada o tarjeta de un resumen: sin fondo
      tomas.forEach((toma, k) => {
        fondo.push({frame: inicio + cortes[k], ...fondoDe(toma)});
        const propios = sonidosDe(toma, (cortes[k + 1] - cortes[k]) / fps, palabrasEn(subtitulos, cortes[k], cortes[k + 1], fps));
        if (toma.lugar === 'tormenta' && tomas[k - 1]?.lugar !== 'tormenta') {
          // la tormenta entera, aunque tenga varias tomas
          let fin = k + 1;
          while (tomas[fin]?.lugar === 'tormenta') fin++;
          propios.push(...truenosDe(cortes[k] / fps, cortes[fin] / fps).map((g) => ({...g, t: g.t - cortes[k] / fps})));
        }
        for (const g of propios) {
          const lista = archivos[g.sonido];
          if (!lista?.length) continue;
          // al azar pero nunca el mismo archivo dos veces seguidas
          const frame = inicio + cortes[k] + Math.round(g.t * fps);
          const salto = lista.length > 1 ? 1 + Math.floor(random(`sonido-${g.sonido}-${frame}`) * (lista.length - 1)) : 0;
          const n = ((ultimo[g.sonido] ?? 0) + salto) % lista.length;
          ultimo[g.sonido] = n;
          golpes.push({...g, frame, src: lista[n]});
        }
      });
      inicio += frames;
    });
    return {golpes, fondo};
  }, [escenas, cargado, archivos, fps]);

  // el fondo cambia con cada toma en unos fotogramas, no de golpe
  const nivel = (sonido: Sonido, f: number) => {
    const k = fondo.filter((a) => a.frame <= f).length - 1;
    const [antes, ahora] = [fondo[Math.max(0, k - 1)], fondo[k]].map((a) => (a.sonido === sonido ? a.nivel : 0));
    return interpolate(f - fondo[k].frame, [0, 10], [antes, ahora], {extrapolateRight: 'clamp'});
  };
  return (
    <>
      {[...new Set(fondo.flatMap((a) => a.sonido ?? []))].map((sonido) => {
        const entrada = sonido === 'temporal' ? 3 : fps; // la tormenta entra de golpe: es el gancho
        // en bucle: la grabación más corta (calma) dura 33 s
        return archivos[sonido]?.length ? <Audio key={sonido} loop loopVolumeCurveBehavior="extend" src={staticFile(archivos[sonido][0])} volume={(f) => volumen[sonido] * nivel(sonido, f) * Math.min(1, f / entrada)} /> : null;
      })}
      {golpes.map(({sonido, frame, src, dura, fuerza}, i) => {
        const largo = dura && Math.max(12, Math.round(dura * fps));
        return (
          <Sequence key={i} from={frame} durationInFrames={largo} layout="none">
            <Audio src={staticFile(src)} volume={(f) => volumen[sonido] * fuerza * (largo ? Math.min(1, f / 3, (largo - f) / 9) : 1)} />
          </Sequence>
        );
      })}
    </>
  );
};
