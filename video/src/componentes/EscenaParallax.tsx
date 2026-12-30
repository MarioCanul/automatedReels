import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {estilo} from '../estilo.ts';
import type {Canal} from '../esquema.ts';
import {EscenaImagen} from './EscenaImagen.tsx';
import {mascaraFrente} from './mascara.ts';

const h = estilo.narrado;
const p = h.parallax;
type Movimiento = (typeof p.movimientos)[number];

/**
 * Trayectoria de la cámara de cada movimiento: posición (fracción del encuadre) al empezar y al acabar,
 * y qué parte de estilo.narrado.parallax.zoom se acerca. La amplitud la da `desplazamiento`.
 */
const trayectorias: Record<Movimiento, {desde: [number, number]; hasta: [number, number]; zoom: number}> = {
  derecha: {desde: [-1, 0], hasta: [1, 0], zoom: 0.4},
  izquierda: {desde: [1, 0], hasta: [-1, 0], zoom: 0.4},
  acercar: {desde: [0, 0.3], hasta: [0, -0.3], zoom: 1},
  subir: {desde: [0, 1], hasta: [0, -1], zoom: 0.5},
};

const vertice = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5); // (0,0) arriba a la izquierda, como la imagen
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// Dos capas rígidas: el fondo (máscara 0) y el primer plano (máscara 1) se desplazan cada uno de una pieza,
// en sentidos opuestos, y el primer plano se acerca un poco más. Cada píxel de pantalla busca de qué punto
// de la imagen viene; unas pocas iteraciones resuelven la franja del borde entre capas.
// Desenfoque de lente: disco de Vogel (patrón fijo: sin ruido ni parpadeo entre fotogramas) con radio según la
// lejanía del mapa de profundidad, nulo en el primer plano. Al desenfocar el fondo no cuentan las muestras que
// caen en el primer plano, así que la silueta no se derrama en un halo sobre lo que tiene detrás.
const fragmento = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uImagen;
uniform sampler2D uMascara;
uniform sampler2D uProfundidad;
uniform bool uConMascara;
uniform vec2 uCubrir;   // recorte tipo object-fit: cover
uniform vec2 uCamara;   // desplazamiento de la cámara en este fotograma
uniform float uZoom;    // acercamiento en este fotograma
uniform float uBase;    // margen para que nunca se vea el borde
uniform float uFoco;
uniform vec2 uPixel;    // un píxel de pantalla en coordenadas de la imagen (sin zoom)
uniform float uRadio;   // px del disco de desenfoque en lo más lejano
out vec4 color;
#define DORADO 2.39996323

float capaEn(vec2 uv) { return texture(uMascara, clamp(uv, 0.0, 1.0)).r; }

void main() {
  vec2 pantalla = (vUv - 0.5) * uCubrir / uBase;
  vec2 uv = pantalla + 0.5;
  float escala = 1.0;
  for (int i = 0; i < 4; i++) {
    float capa = uConMascara ? capaEn(uv) : 0.0;
    float d = capa - uFoco; // fondo: −foco; primer plano: 1 − foco
    escala = 1.0 + uZoom * (0.8 + 0.4 * capa);
    uv = (pantalla + uCamara * d) / escala + 0.5;
  }
  vec3 nitido = texture(uImagen, clamp(uv, 0.0, 1.0)).rgb;
  if (!uConMascara || uRadio <= 0.0) { color = vec4(nitido, 1.0); return; }
  float capa = capaEn(uv);
  float lejania = 1.0 - texture(uProfundidad, clamp(uv, 0.0, 1.0)).r; // el mapa es claro = cerca
  float radio = uRadio * (1.0 - capa) * lejania;
  if (radio < 0.5) { color = vec4(nitido, 1.0); return; }
  vec3 suma = nitido * (1.0 - capa);
  float peso = 1.0 - capa;
  for (int i = 0; i < MUESTRAS; i++) {
    float r = sqrt((float(i) + 0.5) / float(MUESTRAS)) * radio;
    float a = float(i) * DORADO;
    vec2 s = uv + vec2(cos(a), sin(a)) * r * uPixel / escala;
    float w = 1.0 - capaEn(s);
    suma += texture(uImagen, clamp(s, 0.0, 1.0)).rgb * w;
    peso += w;
  }
  color = vec4(peso > 0.001 ? suma / peso : nitido, 1.0);
}`;

type Estado = {gl: WebGL2RenderingContext; u: Record<string, WebGLUniformLocation | null>};

const cargar = (src: string) =>
  new Promise<HTMLImageElement>((ok, mal) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error(`No se pudo cargar ${src}`));
    img.src = staticFile(src);
  });

/** Máscara de primer plano en pequeño, como canvas para subirla a la GPU. */
const mascaraDe = (mapa: HTMLImageElement) => {
  const ancho = p.mascara.ancho;
  const alto = Math.max(1, Math.round((ancho * mapa.naturalHeight) / mapa.naturalWidth));
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d', {willReadFrequently: true})!;
  ctx.drawImage(mapa, 0, 0, ancho, alto);
  const datos = ctx.getImageData(0, 0, ancho, alto);
  const gris = new Uint8Array(ancho * alto);
  for (let i = 0; i < gris.length; i++) gris[i] = datos.data[i * 4];
  const m = mascaraFrente(gris, ancho, alto, p.mascara.dilatar, p.mascara.suavizar, p.mascara.valle);
  for (let i = 0; i < m.length; i++) {
    datos.data[i * 4] = datos.data[i * 4 + 1] = datos.data[i * 4 + 2] = m[i];
    datos.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(datos, 0, 0);
  return lienzo;
};

const compilar = (gl: WebGL2RenderingContext, tipo: number, codigo: string) => {
  const s = gl.createShader(tipo)!;
  gl.shaderSource(s, codigo);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader de parallax: ${gl.getShaderInfoLog(s)}`);
  return s;
};

const textura = (gl: WebGL2RenderingContext, unidad: number, fuente: TexImageSource) => {
  gl.activeTexture(gl.TEXTURE0 + unidad);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fuente);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
};

const preparar = (lienzo: HTMLCanvasElement, img: HTMLImageElement, mascara: HTMLCanvasElement | null, mapa: HTMLImageElement | null, radio: number): Estado | null => {
  const gl = lienzo.getContext('webgl2', {preserveDrawingBuffer: true, antialias: false});
  if (!gl) return null;
  const programa = gl.createProgram()!;
  gl.attachShader(programa, compilar(gl, gl.VERTEX_SHADER, vertice));
  // el número de muestras va como constante: GLSL ES necesita bucles de longitud fija
  gl.attachShader(programa, compilar(gl, gl.FRAGMENT_SHADER, fragmento.replace('precision highp float;', `precision highp float;\n#define MUESTRAS ${p.desenfoque.muestras}`)));
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) throw new Error(`Programa de parallax: ${gl.getProgramInfoLog(programa)}`);
  gl.useProgram(programa);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(programa, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  textura(gl, 0, img);
  if (mascara) textura(gl, 1, mascara);
  if (mapa) textura(gl, 2, mapa);
  const nombres = ['uImagen', 'uMascara', 'uProfundidad', 'uConMascara', 'uCubrir', 'uCamara', 'uZoom', 'uBase', 'uFoco', 'uPixel', 'uRadio'];
  const u = Object.fromEntries(nombres.map((n) => [n, gl.getUniformLocation(programa, n)]));
  gl.uniform1i(u.uImagen, 0);
  gl.uniform1i(u.uMascara, 1);
  gl.uniform1i(u.uProfundidad, 2);
  gl.uniform1i(u.uConMascara, mascara && mapa ? 1 : 0);

  // object-fit: cover, con la proporción de la imagen frente a la del video
  const proporcion = img.naturalWidth / img.naturalHeight / (lienzo.width / lienzo.height);
  const cubrir = [proporcion > 1 ? 1 / proporcion : 1, proporcion > 1 ? 1 : proporcion];
  gl.uniform2f(u.uCubrir, cubrir[0], cubrir[1]);
  // lo que más se desplaza un punto es desplazamiento × su distancia al foco: ese margen nunca deja ver el borde
  const base = 1 + 2 * p.desplazamiento * Math.max(p.foco, 1 - p.foco) + 0.01;
  gl.uniform1f(u.uBase, base);
  gl.uniform1f(u.uFoco, p.foco);
  gl.uniform2f(u.uPixel, cubrir[0] / base / lienzo.width, cubrir[1] / base / lienzo.height);
  // el radio está pensado para 1080 px de lado corto: igual en vertical y en horizontal
  gl.uniform1f(u.uRadio, (radio * Math.min(lienzo.width, lienzo.height)) / 1080);
  return {gl, u};
};

/**
 * Imagen a pantalla completa con parallax 2.5D por capas: la cámara se desplaza y el primer plano se mueve
 * contra el fondo, cada uno de una pieza, según la máscara sacada del mapa de profundidad. Sin mapa, la cámara
 * se mueve igual pero sin capas. Con `entrada`, aparece desde negro como EscenaImagen; sin ella, corte seco
 * (los planos dentro de una escena). Sin WebGL (no debería pasar en el render, que lo activa) vuelve al zoom.
 */
export const EscenaParallax: React.FC<{src: string; profundidad?: string; duracion: number; indice: number; entrada?: boolean; canal: Canal}> = ({
  src,
  profundidad,
  duracion,
  indice,
  entrada = true,
  canal,
}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const lienzo = useRef<HTMLCanvasElement>(null);
  const estado = useRef<Estado | null>(null);
  const [imagenes, setImagenes] = useState<{img: HTMLImageElement; mascara: HTMLCanvasElement | null; mapa: HTMLImageElement | null} | null>(null);
  const [sinWebgl, setSinWebgl] = useState(false);
  const [espera] = useState(() => delayRender(`Parallax: cargando ${src}`));
  const liberado = useRef(false);
  const liberar = () => {
    if (liberado.current) return;
    liberado.current = true;
    continueRender(espera);
  };

  useEffect(() => {
    Promise.all([cargar(src), profundidad ? cargar(profundidad) : null])
      .then(([img, mapa]) => setImagenes({img, mascara: mapa ? mascaraDe(mapa) : null, mapa}))
      .catch((e) => cancelRender(e));
  }, [src, profundidad]);

  // Al tener las imágenes: crea el contexto una vez y libera la GPU al desmontar la escena.
  useLayoutEffect(() => {
    if (!imagenes || !lienzo.current) return;
    try {
      estado.current = preparar(lienzo.current, imagenes.img, imagenes.mascara, imagenes.mapa, estilo.canales[canal].desenfoque);
    } catch (e) {
      cancelRender(e);
      return;
    }
    if (!estado.current) {
      console.warn('[parallax] WebGL2 no disponible: la escena usa el zoom normal');
      setSinWebgl(true);
      liberar();
    }
    return () => {
      estado.current?.gl.getExtension('WEBGL_lose_context')?.loseContext();
      estado.current = null;
    };
  }, [imagenes, espera, canal]);

  // Un dibujo por fotograma; el primero libera el render.
  useLayoutEffect(() => {
    const e = estado.current;
    if (!e) return;
    const {gl, u} = e;
    const t = interpolate(frame, [0, duracion], [0, 1], {extrapolateRight: 'clamp'});
    const suave = t * t * (3 - 2 * t); // arranca y frena con suavidad
    const mov = trayectorias[p.movimientos[indice % p.movimientos.length]];
    const [x, y] = [0, 1].map((k) => (mov.desde[k] + (mov.hasta[k] - mov.desde[k]) * suave) * p.desplazamiento);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(u.uCamara, x, y);
    gl.uniform1f(u.uZoom, p.zoom * mov.zoom * suave);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    liberar();
  }, [frame, duracion, indice, imagenes, espera]);

  if (sinWebgl) return <EscenaImagen src={src} duracion={duracion} entrada={entrada} />;
  const opacidad = entrada ? interpolate(frame, [0, h.fundidoFrames], [0, 1], {extrapolateRight: 'clamp'}) : 1;
  return (
    <AbsoluteFill style={{opacity: opacidad}}>
      <canvas ref={lienzo} width={width} height={height} style={{width: '100%', height: '100%'}} />
    </AbsoluteFill>
  );
};
