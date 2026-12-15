// Planos dentro de una escena: cada plano extra empieza cuando la voz dice su `desde` (una palabra o frase
// del texto de la escena). Lo usan la composición (tiempos reales de la voz) y validar.ts (antes de gastar).
import type {Caption} from '@remotion/captions';

/** Palabra sin mayúsculas, tildes ni signos: "¿Tristeza," → "tristeza". */
export const normalizar = (palabra: string) =>
  palabra
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ]/g, '');

export const palabrasDe = (texto: string) => texto.split(/\s+/).map(normalizar).filter(Boolean);

/**
 * Índice de la primera palabra de cada `desde` dentro de `palabras`, buscando en orden (cada uno después
 * del anterior). null si alguno no aparece: entonces no se sabe dónde cortar.
 */
export const indicesDe = (palabras: string[], desdes: string[]): (number | null)[] => {
  let desdeAqui = 1; // el primer plano ya ocupa el inicio: un corte en la palabra 0 no tendría sentido
  return desdes.map((d) => {
    const buscadas = palabrasDe(d);
    if (!buscadas.length) return null;
    for (let i = desdeAqui; i + buscadas.length <= palabras.length; i++) {
      if (buscadas.every((b, k) => palabras[i + k] === b)) {
        desdeAqui = i + buscadas.length;
        return i;
      }
    }
    return null;
  });
};

/**
 * Fotograma (relativo a la escena) en que empieza cada plano extra, según los tiempos por palabra de la voz.
 * Un `desde` que no se encuentra reparte su corte a partes iguales entre los vecinos. Siempre crecientes y
 * dentro de la escena.
 */
export const cortesDe = (desdes: string[], subtitulos: Caption[], fps: number, frames: number, adelantoMs: number): number[] => {
  const indices = indicesDe(subtitulos.map((s) => normalizar(s.text)), desdes);
  const cortes: (number | null)[] = indices.map((i) =>
    i === null ? null : Math.max(1, Math.round(((subtitulos[i].startMs - adelantoMs) / 1000) * fps)),
  );
  // los que faltan: a partes iguales entre el corte anterior y el siguiente conocidos
  const res: number[] = [];
  for (let k = 0; k < cortes.length; k++) {
    const c = cortes[k];
    if (c !== null) {
      res.push(c);
      continue;
    }
    const antes = res.length ? res[res.length - 1] : 0;
    let j = k;
    while (j < cortes.length && cortes[j] === null) j++;
    const despues = j < cortes.length ? cortes[j]! : frames;
    res.push(Math.round(antes + (despues - antes) / (j - k + 1)));
  }
  for (let k = 0; k < res.length; k++) res[k] = Math.min(frames - 1, Math.max(res[k], (k ? res[k - 1] : 0) + 1));
  return res;
};

/**
 * Milisegundos que se ve cada plano de una escena con la voz ya generada (el primero sin su fundido de
 * entrada desde negro). Tres palabras cortas pueden durar menos de un segundo: esto lo mide de verdad.
 */
export const duracionesPlanos = (desdes: string[], subtitulos: Caption[], escenaMs: number, adelantoMs: number, entradaMs: number): number[] => {
  const cortes = [0, ...cortesDe(desdes, subtitulos, 1000, escenaMs, adelantoMs), escenaMs]; // fps 1000: fotogramas = ms
  return cortes.slice(1).map((c, k) => c - cortes[k] - (k === 0 ? entradaMs : 0));
};
