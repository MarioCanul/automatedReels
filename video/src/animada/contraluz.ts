// Lo común a todos los lugares de Entre Líneas: el cielo, los colores de la luz y el material de las siluetas. Las figuras
// van casi en sombra y la luz del fondo recorta su borde, sin línea de tinta. Cambiar de lugar es cambiar estos valores.
import * as THREE from 'three';
import {estilo} from '../estilo.ts';
import type {LugarSilueta} from './guion.ts';
import {relampago} from './posesMar.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Un número de JS como decimal de GLSL. */
export const n = (x: number) => x.toFixed(6);

/** Valores del ambiente que comparten cielo, agua y figuras: se cambian una vez por fotograma. */
export const crearLuz = () => ({
  uT: {value: 0},
  uFuerza: {value: 1},
  uRizo: {value: 0.5},
  uSol: {value: V(0, 0.2, -1)},
  uDisco: {value: 0},
  uNubes: {value: 0.5},
  uFlash: {value: 0},
  uNiebla: {value: new THREE.Vector2(40, 200)},
  uReflejo: {value: new THREE.Vector4(0, 0, 0, 1)}, // figura sobre el agua: x, z, medio ancho y largo de su reflejo
  uLampara: {value: new THREE.Vector4(0, 0, 0, 0)}, // llama: x, y, z e intensidad
  uSombra: {value: 0}, // cuánto le tapan el sol a una figura (cada persona pone la suya)
  uDesfile: {value: null}, // sombras de la pared de la caverna (textura) y cuánto se ven
  uDesfileK: {value: 0},
  uLlama: {value: new THREE.Color('#ffa24a')},
  ...Object.fromEntries(['uArriba', 'uMedio', 'uHorizonte', 'uSolColor', 'uAgua', 'uAguaClara', 'uEspuma', 'uAmbiente', 'uBorde'].map((c) => [c, {value: new THREE.Color()}])),
}) as Record<string, {value: any}>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Luz = ReturnType<typeof crearLuz>;

export const RAYO = [-30, -175] as const; // dónde cae (x, z)

export const RUIDO = `
  float azar2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float ruido(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(azar2(i), azar2(i + vec2(1, 0)), f.x), mix(azar2(i + vec2(0, 1)), azar2(i + vec2(1, 1)), f.x), f.y);
  }
  float nube(vec2 p) { float s = 0., k = .5; for (int i = 0; i < 5; i++) { s += k * ruido(p); p = p * 2.03 + 17.; k *= .5; } return s; }
`;
export const UNIFORMES = `
  uniform float uT, uFuerza, uRizo, uDisco, uNubes, uFlash;
  uniform vec3 uSol, uArriba, uMedio, uHorizonte, uSolColor, uAgua, uAguaClara, uEspuma, uAmbiente, uBorde;
  uniform vec2 uNiebla;
  uniform vec4 uReflejo, uLampara;
  uniform vec3 uLlama;
`;
export const CIELO = `
  vec3 cielo(vec3 d, float detalle) {
    float h = max(d.y, 0.);
    vec3 c = mix(uHorizonte, uMedio, smoothstep(0., .16, h));
    c = mix(c, uArriba, smoothstep(.1, .5, h));
    float s = max(dot(d, uSol), 0.);
    c += uSolColor * (.42 * pow(s, 60.) + .2 * pow(s, 9.)) * (1. - .55 * c);
    // nubes en bandas de borde nítido, iluminadas por el lado del sol
    if (detalle > 0.) {
      vec2 p = vec2(d.x / (.35 + h) * 1.5 + uT * .006, h * 5.5 / (.3 + h));
      float m = nube(p * vec2(1.1, 2.1) + 3.7);
      float cuerpo = smoothstep(.5, .56, m) * uNubes * smoothstep(.02, .12, h);
      float filo = smoothstep(.5, .53, m) - smoothstep(.53, .6, m);
      vec3 tono = mix(mix(uMedio, uArriba, .55) * .82, uHorizonte, .25 + .5 * pow(s, 12.));
      c = mix(c, tono, cuerpo * .8);
      c += uSolColor * filo * uNubes * (.12 + .5 * pow(s, 14.)) * smoothstep(.02, .1, h);
      // el rayo enciende las nubes a su alrededor y deja el resto del cielo oscuro
      float cerca = exp(-4.5 * abs(d.x / max(-d.z, .1) - ${n(RAYO[0] / -RAYO[1])}));
      c += uBorde * uFlash * cerca * (.3 + .9 * smoothstep(.62, .45, m)) * .95;
    }
    return c;
  }
`;

export const FINAL = `
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (azar2(gl_FragCoord.xy + fract(uT) * 61.) - .5) * .014; // grano: evita bandas en los degradados
`;

/**
 * Material de las figuras: casi en sombra, con la luz del fondo recortando el borde. Pinta por vértice.
 * `rota`: la tela se deshilacha hacia abajo (usa las uv); `tela`: cuánta luz
 * del sol la atraviesa; `sombra`: solo una mancha oscura en el suelo (difusa: se deshace en el borde; larga: de los pies hacia la cámara, con el sol muy bajo); `interior`: el sol no le llega.
 */
export const silueta = (luz: Luz, {rota = 0, tela = 0, sombra = false, interior = false}: {rota?: number; tela?: number; sombra?: boolean | 'difusa' | 'larga'; interior?: boolean} = {}) =>
  new THREE.ShaderMaterial({
    uniforms: luz,
    side: THREE.DoubleSide,
    transparent: Boolean(sombra),
    depthWrite: !sombra,
    vertexShader: `
      attribute vec3 color; varying vec3 vC, vN, vP; varying vec2 vUv;
      void main() { vC = color; vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${UNIFORMES}${RUIDO}
      uniform float uSombra; varying vec3 vC, vN, vP; varying vec2 vUv;
      void main() {
        ${rota ? `float r = ruido(vec2(vUv.x * 9., 2.)) * .5 + ruido(vec2(vUv.x * 31., 5.)) * .18;
        if (vUv.y < ${n(rota)} * r) discard;
        if (abs(vUv.x - .62 - .05 * ruido(vec2(vUv.y * 7., 1.))) < .035 * smoothstep(.75, .1, vUv.y)) discard;` : ''}
        ${sombra ? `gl_FragColor = vec4(uAgua * .4, ${sombra === 'difusa' ? '.45 * smoothstep(1., .1, length(vUv - .5) * 2.)' : sombra === 'larga' ? '.62 * smoothstep(1., .3, abs(vUv.x - .5) * 2.) * smoothstep(0., .85, vUv.y) * smoothstep(1., .97, vUv.y)' : '.42'}); return;` : ''}
        vec3 v = normalize(cameraPosition - vP), m = normalize(vN);
        if (dot(m, v) < 0.) m = -m;
        float lejos = length(cameraPosition - vP);
        float sol = dot(m, uSol);
        vec3 c = vC * uAmbiente * (1.05 + .5 * m.y);
        ${interior ? '' : 'c += vC * uSolColor * smoothstep(-.05, .35, sol) * .85 * (1. - uSombra);'}
        float canto = pow(1. - max(dot(m, v), 0.), 2.6) * (1. - .7 * max(m.y, 0.)); // las caras planas de arriba no se encienden enteras
        ${interior ? '' : 'c += uBorde * smoothstep(.22, .5, canto) * smoothstep(-.35, .3, sol) * .62 * (1. - .85 * uSombra);'}
        ${tela ? `c += vC * uSolColor * ${n(tela)} * pow(max(dot(-v, uSol), 0.), 5.) * step(.5, uDisco * 20.);` : ''}
        if (uLampara.w > 0.) { // la llama: ilumina de cerca y se apaga con la distancia
          vec3 l = uLampara.xyz - vP; float d = length(l);
          float k = uLampara.w * smoothstep(-.25, .8, dot(m, l / d)) / (.5 + 1.6 * d * d);
          c += vC * uLlama * k / (1. + .45 * k); // lo que está pegado a ella no se quema
        }
        c *= 1. - .5 * uSombra;
        c *= 1. - .9 * min(uFlash * 1.3, 1.); // el relámpago está detrás: la figura se recorta en negro
        c = mix(c, uHorizonte, .85 * smoothstep(uNiebla.x, uNiebla.y, lejos));
        ${FINAL}
      }`,
  });

/** El cielo: una cúpula que acompaña a la cámara. */
export const crearCielo = (luz: Luz) => {
  const cupula = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: luz, side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }',
      fragmentShader: `${UNIFORMES}${RUIDO}${CIELO}
        varying vec3 vD;
        void main() {
          vec3 d = normalize(vD);
          vec3 c = cielo(d, 1.);
          float s = distance(d, uSol);
          c = mix(c, uSolColor * 1.12, uDisco > 0. ? smoothstep(uDisco, uDisco * .94, s) : 0.);
          ${FINAL}
        }`,
    }),
  );
  cupula.renderOrder = -2;
  cupula.frustumCulled = false;
  return cupula;
};

/** Pone la luz de un lugar. `llama`: intensidad de la lámpara (librería). */
export const iluminar = (luz: Luz, lugar: LugarSilueta, t: number, reflejo: [number, number, number, number], llama: [number, number, number, number]) => {
  const c = estilo.narrado.animada.contraluz[lugar];
  luz.uT.value = t;
  luz.uFuerza.value = c.olas;
  luz.uRizo.value = c.rizo;
  luz.uSol.value.set(...c.sol);
  if ('sube' in c) luz.uSol.value.y += c.sube * t; // el sol de la mañana sube mientras dura la escena
  luz.uSol.value.normalize();
  luz.uDisco.value = c.discoSol;
  luz.uNubes.value = c.nubes;
  luz.uFlash.value = c.lluvia ? relampago(t) : 0;
  luz.uNiebla.value.set(...c.niebla);
  luz.uReflejo.value.set(...reflejo);
  luz.uLampara.value.set(...llama);
  const {arriba, medio, horizonte, sol, agua, aguaClara, espuma, ambiente, borde} = c.color;
  Object.entries({uArriba: arriba, uMedio: medio, uHorizonte: horizonte, uSolColor: sol, uAgua: agua, uAguaClara: aguaClara, uEspuma: espuma, uAmbiente: ambiente, uBorde: borde}).forEach(([k, v]) => luz[k].value.set(v));
};
