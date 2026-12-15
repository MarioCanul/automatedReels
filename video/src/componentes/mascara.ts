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
export const mascaraFrente = (gris: ArrayLike<number>, ancho: number, alto: number, dilatar: number, suavizar: number): Uint8Array => {
  const umbral = umbralOtsu(gris);
  let m: Float32Array = new Float32Array(gris.length);
  for (let i = 0; i < gris.length; i++) m[i] = gris[i] > umbral ? 1 : 0;
  m = filtrar(m, ancho, alto, dilatar, (v) => Math.max(...v));
  m = filtrar(m, ancho, alto, suavizar, (v) => v.reduce((a, b) => a + b, 0) / v.length);
  return Uint8Array.from(m, (v) => Math.round(v * 255));
};
