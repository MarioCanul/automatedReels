// El mar de Entre Líneas: agua pintada en la tarjeta gráfica, lluvia y rayo. Las olas son las de mapa.ts (`ola`), así que
// los barcos se apoyan en la misma superficie que se ve. El cielo y los colores son los de contraluz.ts.
import {random} from 'remotion';
import * as THREE from 'three';
import {estilo} from '../estilo.ts';
import {CIELO, FINAL, n, RAYO, RUIDO, UNIFORMES, type Luz} from './contraluz.ts';
import type {LugarSilueta} from './guion.ts';
import {CRESTA, OLAS} from './mapa.ts';
import {crearTubo, malla, plano} from './piezas.ts';
import {relampago} from './posesMar.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const azar = (s: string, min = 0, max = 1) => min + random(`mar-${s}`) * (max - min);

const OLA = `
  float ola(vec2 p, out vec2 d) {
    float y = 0.; d = vec2(0.);
${OLAS.map(([dx, dz, largo, alto, fase]) => {
  const k = (2 * Math.PI) / largo;
  return `    { float f = ${n(k)} * dot(p, vec2(${n(dx)}, ${n(dz)})) - ${n(Math.sqrt(9.8 * k))} * uT + ${n(fase)}; float s = max(.5 + .5 * sin(f), 1e-4);
      y += ${n(alto)} * (2. * pow(s, ${n(CRESTA)}) - 1.); d += ${n(alto * CRESTA * k)} * pow(s, ${n(CRESTA - 1)}) * cos(f) * vec2(${n(dx)}, ${n(dz)}); }`;
}).join('\n')}
    d *= uFuerza;
    return y * uFuerza;
  }
`;
export const crearMar = (luz: Luz) => {
  const grupo = new THREE.Group();

  // --- agua: malla apretada cerca del centro y muy ancha a lo lejos
  const g = new THREE.PlaneGeometry(2, 2, 420, 420).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const abrir = (u: number) => u * (0.045 + 0.955 * Math.abs(u) ** 2.6) * 420;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, abrir(pos.getX(i)), 0, abrir(pos.getZ(i)));
  const agua = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: luz,
      vertexShader: `${UNIFORMES}${OLA} varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vec2 d; w.y += ola(w.xz, d); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${UNIFORMES}${RUIDO}${CIELO}${OLA}
        varying vec3 vP;
        float rizos(vec2 p) { return nube(p * vec2(.9, 1.5) + vec2(uT * .35, uT * .55)) + .5 * ruido(p * vec2(2.3, 4.1) - vec2(uT * .8, -uT * .5)); }
        void main() {
          vec2 d; float h = ola(vP.xz, d);
          vec3 aOjo = cameraPosition - vP;
          float lejos = length(aOjo);
          vec3 v = aOjo / lejos;
          // rizos pequeños: solo inclinan la luz, no mueven la superficie; se borran a lo lejos
          vec2 e = vec2(.07, 0.);
          float r0 = rizos(vP.xz);
          vec2 r = vec2(rizos(vP.xz + e.xy) - r0, rizos(vP.xz + e.yx) - r0) / e.x * uRizo * .3 / (1. + lejos * .018);
          vec3 m = normalize(vec3(-d.x - r.x, 1., -d.y - r.y));
          float f = .03 + .97 * pow(1. - max(dot(m, v), 0.), 4.);
          vec3 ref = reflect(-v, m); ref.y = abs(ref.y);
          vec3 espejo = cielo(normalize(ref), 0.) + uBorde * uFlash * .35;
          float alto = h / (3.2 * uFuerza + .05);
          vec3 cuerpo = mix(uAgua, uAguaClara, smoothstep(-.35, .75, alto) * .75);
          // vetas claras y oscuras, como pinceladas largas: sin ellas, desde arriba el agua es un color liso
          float vetas = nube(vP.xz * vec2(.35, 1.1) + r * .5 + vec2(uT * .05, uT * .12));
          cuerpo = mix(cuerpo, uAguaClara, .5 * smoothstep(.5, .56, vetas) * (1. - .6 * uFuerza));
          cuerpo *= 1. - .3 * smoothstep(.44, .38, vetas);
          // manchas de pincel: el reflejo entra en escalones, no en degradado
          float k = f * .92;
          k = mix(k, floor(k * 6. + .5) / 6., .55);
          vec3 c = mix(cuerpo, espejo, k);
          // camino de luz bajo el sol
          float b = pow(max(dot(ref, uSol), 0.), mix(26., 240., clamp(uDisco * 20., 0., 1.)));
          c += uSolColor * smoothstep(.28, .5, b) * (uDisco > 0. ? .85 : .1);
          // reflejo oscuro de la figura, roto por los rizos y estirado hacia la cámara
          if (uReflejo.z > 0.) {
            vec2 p = vP.xz - uReflejo.xy, al = normalize(cameraPosition.xz - uReflejo.xy);
            vec2 q = vec2(dot(p, vec2(al.y, -al.x)), dot(p, al)); // a lo ancho y hacia la cámara
            q.x += r.x * 1.4 * (.4 + .12 * q.y);
            float s = (1. - smoothstep(.7, 1.05, abs(q.x) / uReflejo.z)) * smoothstep(-.4, .2, q.y) * (1. - smoothstep(.5, 1., q.y / uReflejo.w));
            c = mix(c, uAgua * .8, s * mix(.9, .5, smoothstep(.2, .45, q.y / uReflejo.w))); // casco oscuro; más allá, la vela
          }
          // espuma: vetas en las crestas empinadas
          float empina = length(d);
          float veta = abs(nube(vP.xz * vec2(.32, .75) + vec2(0., -uT * .5)) - .5) + .35 * abs(ruido(vP.xz * vec2(1.4, 3.2)) - .5);
          float cresta = smoothstep(.16, .62, alto) * smoothstep(.12, .34, empina);
          float esp = smoothstep(.13 * cresta + .012, .02, veta) * smoothstep(.02, .4, cresta) + .85 * smoothstep(.8, 1.02, alto + .5 * (ruido(vP.xz * 1.7) - .5)) * smoothstep(.1, .3, empina);
          c = mix(c, uEspuma * (.5 + .5 * f + uFlash * .3), clamp(esp, 0., 1.) * smoothstep(.3, .8, uFuerza));
          c = mix(c, mix(uHorizonte, uMedio, .12), smoothstep(uNiebla.x, uNiebla.y, lejos) * .96);
          ${FINAL}
        }`,
    }),
  );
  agua.frustumCulled = false;
  grupo.add(agua);

  // --- rayo: una línea quebrada al fondo, solo mientras dura el golpe de luz
  const rayo = new THREE.Group();
  const quiebro = (s: string, x: number, y0: number, y1: number, r: number) => {
    const pasos = 11;
    const t = crearTubo(plano('#eaf6f7'), (u) => r * (1 - 0.6 * u), {anillos: 220, lados: 5});
    const codos = Array.from({length: pasos + 1}, (_, i) => V(x + (i ? azar(`${s}${i}`, -5, 5) : 0) + i * 0.7, y0 + ((y1 - y0) * i) / pasos, 0));
    t.poner(codos.flatMap((p, i) => (i ? [codos[i - 1].clone().lerp(p, 0.06), codos[i - 1].clone().lerp(p, 0.94)] : []))); // casi rectas: que quiebre, no que ondule
    rayo.add(t.malla);
  };
  quiebro('r', 0, 95, 0, 0.55);
  quiebro('s', 4, 58, 22, 0.3);
  rayo.position.set(RAYO[0], 0, RAYO[1]);
  grupo.add(rayo);

  // --- lluvia: trazos delante de la cámara, en su espacio
  const lluvia = new THREE.Group();
  const gota = plano('#cfe0e2', {transparent: true, opacity: 0.3, depthWrite: false});
  const gotas = Array.from({length: 340}, (_, i) => {
    const z = azar(`z${i}`, 4, 22);
    const o = malla(new THREE.PlaneGeometry(0.0011 * z + 0.002, azar(`l${i}`, 0.45, 0.9)), gota, [0, 0, 0], false);
    o.rotation.z = 0.2;
    lluvia.add(o);
    return {o, z, x: azar(`x${i}`, -0.5, 0.5), y: azar(`y${i}`), v: azar(`v${i}`, 15, 21)};
  });
  grupo.add(lluvia);

  return {
    grupo,
    aplicar: (t: number, lugar: LugarSilueta, camara: THREE.Camera) => {
      const c = estilo.narrado.animada.contraluz[lugar];
      rayo.visible = c.lluvia > 0 && relampago(t) > 0.25;
      lluvia.visible = c.lluvia > 0;
      if (lluvia.visible) {
        gota.opacity = c.lluvia;
        lluvia.position.copy(camara.position);
        lluvia.quaternion.copy(camara.quaternion);
        for (const {o, z, x, y, v} of gotas) {
          const alto = 0.8 * z; // de arriba abajo del cuadro, con margen
          const cae = ((y * alto + t * v) % alto) - alto / 2;
          o.position.set(x * 0.6 * z + cae * 0.2, -cae, -z);
        }
      }
    },
  };
};
