// Máscara de primer plano para el parallax por capas, a partir del mapa de profundidad (claro = cerca).
// Se calcula en pequeño (estilo.narrado.parallax.mascara.ancho) y la GPU la amplía con filtro lineal.

/** Umbral de Otsu (0–255): separa los valores en dos grupos con la mayor diferencia entre sus medias. */
export const umbralOtsu = (valores: ArrayLike<number>): number => {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < valores.length; i++) hist[valores[i]]++;
  const total = valores.length;
  let suma = 0;
  for (let i = 0; i < 256; i++) suma += i * hist[i];
  let sumaFondo = 0;
  let pesoFondo = 0;
  let mejor = 0;
  let umbral = 128;
  for (let t = 0; t < 256; t++) {
    pesoFondo += hist[t];
    if (!pesoFondo) continue;
    const pesoFrente = total - pesoFondo;
    if (!pesoFrente) break;
    sumaFondo += t * hist[t];
    const mediaFondo = sumaFondo / pesoFondo;
    const mediaFrente = (suma - sumaFondo) / pesoFrente;
    const varianza = pesoFondo * pesoFrente * (mediaFondo - mediaFrente) ** 2;
    if (varianza > mejor) {
      mejor = varianza;
      umbral = t;
    }
  }
  return umbral;
};

/**
 * Umbral de corte entre capas en el valle más profundo del histograma: la profundidad que menos píxeles tienen
 * (con ±`radio` niveles de margen), con el primer plano entre `frente[0]` y `frente[1]` de la imagen. Así el
 * borde entre capas cae en un salto de profundidad (la silueta) y nunca atraviesa una superficie continua: con
 * Otsu, una persona en 3/4 (cabeza más atrás que el hombro) o tras un marco de puerta quedaba partida en dos
 * capas y la cara y lo que sostenía se rasgaban. Un objeto sostenido muy delante (una caja ante la cara) puede
 * quedar solo en el primer plano: se desliza sobre la persona, que es un parallax creíble.
 */
export const umbralValle = (valores: ArrayLike<number>, radio: number, frente: readonly [number, number]): number => {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < valores.length; i++) hist[valores[i]]++;
  const acum = [0];
  for (let i = 0; i < 256; i++) acum.push(acum[i] + hist[i]);
  const total = valores.length;
  let mejor = Infinity;
  let umbral = -1;
  for (let t = 0; t < 255; t++) {
    const enFrente = (total - acum[t + 1]) / total; // píxeles > t
    if (enFrente < frente[0] || enFrente > frente[1]) continue;
    const cerca = acum[Math.min(256, t + radio + 1)] - acum[Math.max(0, t - radio)]; // píxeles a ±radio del corte
    if (cerca < mejor) {
      mejor = cerca;
      umbral = t;
    }
  }
  return umbral < 0 ? umbralOtsu(valores) : umbral; // ningún corte deja el frente en ese rango: el de siempre
};

/** Aplica `f` (máximo o media) a cada píxel en un cuadrado de lado 2·radio+1, por filas y luego por columnas. */
const filtrar = (m: Float32Array, ancho: number, alto: number, radio: number, f: (vals: number[]) => number): Float32Array => {
  if (radio < 1) return m;
  const tmp = new Float32Array(m.length);
  const out = new Float32Array(m.length);
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const vals = [];
      for (let k = -radio; k <= radio; k++) vals.push(m[y * ancho + Math.min(ancho - 1, Math.max(0, x + k))]);
      tmp[y * ancho + x] = f(vals);
    }
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const vals = [];
      for (let k = -radio; k <= radio; k++) vals.push(tmp[Math.min(alto - 1, Math.max(0, y + k)) * ancho + x]);
      out[y * ancho + x] = f(vals);
    }
  return out;
};

/**
 * Primer plano (1) y fondo (0) de un mapa de profundidad en gris. El primer plano se ensancha `dilatar` px
 * para que manos, pelo y bordes se muevan con la persona (el estiramiento queda en el fondo, donde se nota
 * menos) y el borde se suaviza `suavizar` px para que el paso entre capas no corte.
 */
export const mascaraFrente = (
  gris: ArrayLike<number>,
  ancho: number,
  alto: number,
  dilatar: number,
  suavizar: number,
  valle: {radio: number; frente: readonly [number, number]},
): Uint8Array => {
  const umbral = umbralValle(gris, valle.radio, valle.frente);
  let m: Float32Array = new Float32Array(gris.length);
  for (let i = 0; i < gris.length; i++) m[i] = gris[i] > umbral ? 1 : 0;
  m = filtrar(m, ancho, alto, dilatar, (v) => Math.max(...v));
  m = filtrar(m, ancho, alto, suavizar, (v) => v.reduce((a, b) => a + b, 0) / v.length);
  return Uint8Array.from(m, (v) => Math.round(v * 255));
};
