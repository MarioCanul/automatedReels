// Frases que los subtítulos nunca parten entre dos páginas (estilo.subtitulos.juntas, p. ej. el nombre del canal).
import type {Caption} from '@remotion/captions';
import {normalizar, palabrasDe} from './planos.ts';

/** Une en un solo token las palabras seguidas que forman cada frase de `frases`: se muestran y resaltan juntas. */
export const unirFrases = (subtitulos: Caption[], frases: readonly string[]): Caption[] => {
  const buscadas = frases.map(palabrasDe).filter((f) => f.length > 1);
  const res: Caption[] = [];
  for (let i = 0; i < subtitulos.length; i++) {
    const f = buscadas.find((b) => b.every((p, k) => subtitulos[i + k] && normalizar(subtitulos[i + k].text) === p));
    if (!f) {
      res.push(subtitulos[i]);
      continue;
    }
    const grupo = subtitulos.slice(i, i + f.length);
    res.push({...grupo[0], text: grupo.map((c) => c.text).join(''), endMs: grupo[grupo.length - 1].endMs});
    i += f.length - 1;
  }
  return res;
};
