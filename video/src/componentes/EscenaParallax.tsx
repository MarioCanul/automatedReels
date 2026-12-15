import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {estilo} from '../estilo.ts';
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
const fragmento = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uImagen;
uniform sampler2D uMascara;
uniform bool uConMascara;
uniform vec2 uCubrir;   // recorte tipo object-fit: cover
uniform vec2 uCamara;   // desplazamiento de la cámara en este fotograma
uniform float uZoom;    // acercamiento en este fotograma
uniform float uBase;    // margen para que nunca se vea el borde
uniform float uFoco;
out vec4 color;

void main() {
  vec2 pantalla = (vUv - 0.5) * uCubrir / uBase;
  vec2 uv = pantalla + 0.5;
  for (int i = 0; i < 4; i++) {
    float capa = uConMascara ? texture(uMascara, clamp(uv, 0.0, 1.0)).r : 0.0;
    float d = capa - uFoco; // fondo: −foco; primer plano: 1 − foco
    float escala = 1.0 + uZoom * (0.8 + 0.4 * capa);
    uv = (pantalla + uCamara * d) / escala + 0.5;
  }
  color = vec4(texture(uImagen, clamp(uv, 0.0, 1.0)).rgb, 1.0);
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

const preparar = (lienzo: HTMLCanvasElement, img: HTMLImageElement, mascara: HTMLCanvasElement | null): Estado | null => {
  const gl = lienzo.getContext('webgl2', {preserveDrawingBuffer: true, antialias: false});
  if (!gl) return null;
  const programa = gl.createProgram()!;
  gl.attachShader(programa, compilar(gl, gl.VERTEX_SHADER, vertice));
  gl.attachShader(programa, compilar(gl, gl.FRAGMENT_SHADER, fragmento));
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
  const nombres = ['uImagen', 'uMascara', 'uConMascara', 'uCubrir', 'uCamara', 'uZoom', 'uBase', 'uFoco'];
  const u = Object.fromEntries(nombres.map((n) => [n, gl.getUniformLocation(programa, n)]));
  gl.uniform1i(u.uImagen, 0);
  gl.uniform1i(u.uMascara, 1);
  gl.uniform1i(u.uConMascara, mascara ? 1 : 0);

  // object-fit: cover, con la proporción de la imagen frente a la del video
  const proporcion = img.naturalWidth / img.naturalHeight / (lienzo.width / lienzo.height);
  gl.uniform2f(u.uCubrir, proporcion > 1 ? 1 / proporcion : 1, proporcion > 1 ? 1 : proporcion);
  // lo que más se desplaza un punto es desplazamiento × su distancia al foco: ese margen nunca deja ver el borde
  gl.uniform1f(u.uBase, 1 + 2 * p.desplazamiento * Math.max(p.foco, 1 - p.foco) + 0.01);
  gl.uniform1f(u.uFoco, p.foco);
  return {gl, u};
};

/**
 * Imagen a pantalla completa con parallax 2.5D por capas: la cámara se desplaza y el primer plano se mueve
 * contra el fondo, cada uno de una pieza, según la máscara sacada del mapa de profundidad. Sin mapa, la cámara
 * se mueve igual pero sin capas. Con `entrada`, aparece desde negro como EscenaImagen; sin ella, corte seco
 * (los planos dentro de una escena). Sin WebGL (no debería pasar en el render, que lo activa) vuelve al zoom.
 */
export const EscenaParallax: React.FC<{src: string; profundidad?: string; duracion: number; indice: number; entrada?: boolean}> = ({
  src,
  profundidad,
  duracion,
  indice,
  entrada = true,
}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const lienzo = useRef<HTMLCanvasElement>(null);
  const estado = useRef<Estado | null>(null);
  const [imagenes, setImagenes] = useState<{img: HTMLImageElement; mascara: HTMLCanvasElement | null} | null>(null);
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
      .then(([img, mapa]) => setImagenes({img, mascara: mapa ? mascaraDe(mapa) : null}))
      .catch((e) => cancelRender(e));
  }, [src, profundidad]);

  // Al tener las imágenes: crea el contexto una vez y libera la GPU al desmontar la escena.
  useLayoutEffect(() => {
    if (!imagenes || !lienzo.current) return;
    try {
      estado.current = preparar(lienzo.current, imagenes.img, imagenes.mascara);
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
  }, [imagenes, espera]);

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
