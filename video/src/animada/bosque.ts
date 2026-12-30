// El bosque de Lumi junto al puente de troncos. Todo lo quieto se funde en pocas mallas pintadas por vértice (un
// dibujo por malla); el agua se mueve con `aplicar(t)`. Posiciones y formas salen de random(semilla) de Remotion:
// el bosque es idéntico en todos los fotogramas y en todos los videos.
import {random} from 'remotion';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {estilo} from '../estilo.ts';
import {arroyo, cauce, puente, suelo, terreno} from './mapa.ts';
import {crearTubo, deformar, esfera, malla, material, pintar, plano, suave} from './piezas.ts';

const a = estilo.narrado.animada;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const azar = (s: string, min = 0, max = 1) => min + random(`bosque-${s}`) * (max - min);
const elegir = <T>(s: string, lista: readonly T[]) => lista[Math.floor(azar(s) * lista.length)];

/** Tubo quieto como geometría suelta, para fundirlo con lo demás. */
const tubo = (puntos: THREE.Vector3[], radio: (u: number) => number, color: string, lados = 10, anillos = 14) => {
  const t = crearTubo(new THREE.MeshBasicMaterial(), radio, {anillos, lados});
  t.poner(puntos);
  return pintar(t.malla.geometry, color);
};

const lista = (g: THREE.BufferGeometry) => {
  const r = g.index ? g.toNonIndexed() : g;
  for (const n of Object.keys(r.attributes)) if (!['position', 'normal', 'color'].includes(n)) r.deleteAttribute(n);
  return r;
};
const fundir = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map(lista));

/** Copa redonda y abullonada, más clara por arriba. */
const copa = (s: string, r: number, color: string) => {
  const [base, claro] = [new THREE.Color(color), new THREE.Color(color).lerp(new THREE.Color('#fff6c8'), 0.4)];
  const g = esfera(1, 1, 1, 44);
  deformar(g, (p) => {
    const bulto = 0.09 * Math.sin(p.x * 5 + azar(`${s}-f`, 0, 6)) * Math.sin(p.y * 5 + 1) * Math.sin(p.z * 5 + 2) + 0.05 * Math.sin(p.x * 9 + p.y * 7);
    p.multiplyScalar(r * (1 + bulto));
    p.y *= 0.88;
  });
  return pintar(g, (p) => base.clone().lerp(claro, suave(-0.1 * r, 0.75 * r, p.y)));
};

const arbolRedondo = (s: string, x: number, z: number, h: number, color: string) => {
  const y = terreno(x, z);
  const r = h * 0.36;
  const inclina = azar(`${s}-i`, -0.12, 0.12);
  return [
    tubo([V(0, -0.1, 0), V(inclina * 0.4, h * 0.3, 0), V(inclina, h * 0.62, 0)], (u) => h * (0.06 - 0.022 * u), '#8d5f45', 12),
    copa(s, r, color).translate(inclina, h * 0.78, 0),
    copa(`${s}b`, r * 0.66, color).translate(inclina - r * 0.75, h * 0.62, r * 0.25),
    copa(`${s}c`, r * 0.6, color).translate(inclina + r * 0.78, h * 0.66, r * 0.2),
  ].map((g) => g.translate(x, y, z));
};

const pino = (s: string, x: number, z: number, h: number, color: string) => {
  const y = terreno(x, z);
  const [base, claro] = [new THREE.Color(color), new THREE.Color(color).lerp(new THREE.Color('#e9f5c9'), 0.35)];
  const piso = (k: number) => {
    const r = h * (0.27 - k * 0.062);
    const perfil = Array.from({length: 15}, (_, i) => {
      const u = i / 14;
      return new THREE.Vector2(r * Math.pow(1 - u, 0.8) * (0.62 + 0.38 * suave(0, 0.12, u)), h * (0.18 + k * 0.2) + u * h * 0.4);
    });
    const g = new THREE.LatheGeometry([new THREE.Vector2(0, perfil[0].y), ...perfil], 60);
    deformar(g, (p) => {
      const ola = Math.cos(Math.atan2(p.x, p.z) * 9 + k);
      const caida = Math.max(0, 1 - (p.y - perfil[0].y) / (h * 0.4)); // 1 en el borde de la falda
      p.x *= 1 + 0.07 * ola * caida;
      p.z *= 1 + 0.07 * ola * caida;
      p.y -= h * 0.022 * ola * caida * (Math.hypot(p.x, p.z) / r);
    });
    return pintar(g, (p) => base.clone().lerp(claro, suave(h * 0.2, h, p.y)));
  };
  return [tubo([V(0, -0.1, 0), V(0, h * 0.12, 0), V(0, h * 0.26, 0)], () => h * 0.045, '#8d5f45'), piso(0), piso(1), piso(2)].map((g) => g.rotateY(azar(`${s}-g`, 0, 6)).translate(x, y, z));
};

const seta = (s: string, x: number, z: number, h: number, color: string) => {
  const y = suelo(x, z);
  const perfil = Array.from({length: 13}, (_, i) => new THREE.Vector2(h * 0.52 * Math.cos((i / 12) * (Math.PI / 2)), h * 0.42 * Math.sin((i / 12) * (Math.PI / 2))));
  const sombrero = new THREE.LatheGeometry([new THREE.Vector2(0.001, h * 0.05), new THREE.Vector2(h * 0.4, -h * 0.02), ...perfil], 30);
  sombrero.computeVertexNormals();
  const lunares = Array.from({length: 7}, (_, i) => {
    const [ang, alto] = i === 0 ? [0, 1.35] : [(i / 6) * Math.PI * 2 + azar(`${s}-l`, 0, 1), 0.62];
    const n = V(Math.cos(ang) * Math.cos(alto) * 0.52, Math.sin(alto) * 0.42, Math.sin(ang) * Math.cos(alto) * 0.52).multiplyScalar(h);
    const g = esfera(h * 0.075, h * 0.075, h * 0.02, 14);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n.clone().normalize());
    return pintar(g.applyQuaternion(q).translate(n.x, n.y, n.z), '#fff8ea');
  });
  const cabeza = [pintar(sombrero, color), ...lunares].map((g) => g.rotateZ(azar(`${s}-z`, -0.12, 0.12)).translate(0, h * 0.62, 0));
  return [tubo([V(0, -0.03, 0), V(0, h * 0.35, 0), V(0, h * 0.7, 0)], (u) => h * (0.17 - 0.05 * u), '#fff1dc'), ...cabeza].map((g) => g.translate(x, y, z));
};

const flor = (s: string, x: number, z: number, h: number, color: string) => {
  const y = terreno(x, z);
  const [dx, dz] = [azar(`${s}-dx`, -0.07, 0.07), azar(`${s}-dz`, -0.02, 0.06)];
  const n = 6;
  const r = h * 0.16 + 0.018;
  const inclina = azar(`${s}-r`, 0.35, 0.8); // la cara de la flor mira hacia la cámara y arriba
  const cabeza = [
    ...Array.from({length: n}, (_, i) => pintar(esfera(r * 0.58, r * 0.4, r * 0.14, 12).translate(r * 0.62, 0, 0).rotateZ((i / n) * Math.PI * 2), color)),
    pintar(esfera(r * 0.34, r * 0.34, r * 0.22, 12).translate(0, 0, r * 0.08), '#ffd34d'),
  ].map((g) => g.rotateX(-inclina).rotateY(azar(`${s}-y`, -0.4, 0.4)).translate(dx, h, dz));
  const hoja = pintar(esfera(h * 0.15, h * 0.05, h * 0.02, 10).translate(h * 0.13, 0, 0).rotateZ(0.6).rotateY(azar(`${s}-h`, 0, 6)), '#7cbf6b').translate(dx * 0.3, h * 0.35, dz * 0.3);
  return [tubo([V(0, -0.02, 0), V(dx * 0.3, h * 0.5, dz * 0.3), V(dx, h, dz)], () => 0.0085, '#6fae5e', 6, 8), hoja, ...cabeza].map((g) => g.translate(x, y, z));
};

const mata = (s: string, x: number, z: number, h: number) =>
  Array.from({length: 5}, (_, i) => {
    const ang = azar(`${s}-${i}`, 0, Math.PI * 2);
    const [dx, dz] = [Math.cos(ang) * h * 0.5, Math.sin(ang) * h * 0.4];
    return tubo([V(0, -0.02, 0), V(dx * 0.35, h * 0.6, dz * 0.35), V(dx, h * azar(`${s}-${i}h`, 0.8, 1.1), dz)], (u) => h * 0.07 * (1 - 0.9 * u), elegir(`${s}-${i}c`, ['#8fca6e', '#7dbd66', '#a5d67c']), 5, 7).translate(x, terreno(x, z), z);
  });

const piedra = (s: string, x: number, y: number, z: number, r: number) => {
  const g = esfera(r, r * 0.68, r * 0.85, 22);
  deformar(g, (p) => void p.multiplyScalar(1 + 0.1 * Math.sin(p.x * (7 / r) * 0.3 + azar(s, 0, 6)) * Math.cos(p.z * (6 / r) * 0.3)));
  return pintar(g, (p) => new THREE.Color('#9fb0bd').lerp(new THREE.Color('#dfe8ea'), suave(0, r * 0.6, p.y))).rotateY(azar(`${s}g`, 0, 6)).translate(x, y, z);
};

const crearPuente = () => {
  const troncos = [-0.33, -0.11, 0.11, 0.33].flatMap((x, i) => {
    const r = 0.112;
    const z = (u: number) => (u * 2 - 1) * (puente.largo + azar(`tronco-${i}`, -0.03, 0.07));
    const puntos = Array.from({length: 7}, (_, k) => V(x, 0.1 - r + puente.alto * Math.cos((Math.min(1, Math.abs(z(k / 6)) / puente.largo)) * (Math.PI / 2)), z(k / 6)));
    const tapa = (k: 0 | 6) => {
      const g = [[r * 0.9, '#f0d2a4'], [r * 0.6, '#dbb17f'], [r * 0.42, '#f0d2a4'], [r * 0.16, '#c99a6b']] as const;
      return g.map(([radio, c], j) => pintar(esfera(radio, radio, 0.012 + j * 0.004, 20), c).translate(puntos[k].x, puntos[k].y, puntos[k].z + (k ? 1 : -1) * 0.006));
    };
    // vetas: líneas finas y oscuras a lo largo del tronco
    const vetas = [0, 1].map((v) => {
      const ang = azar(`veta-${i}-${v}`, 0.6, 2.5);
      const [u0, u1] = [azar(`veta-${i}-${v}a`, 0.05, 0.45), azar(`veta-${i}-${v}b`, 0.55, 0.95)];
      const en = (u: number) => {
        const zz = z(u);
        const y = 0.1 - r + puente.alto * Math.cos((Math.min(1, Math.abs(zz) / puente.largo)) * (Math.PI / 2));
        return V(x + Math.cos(ang) * r * 0.985, y + Math.sin(ang) * r * 0.985, zz);
      };
      return tubo([en(u0), en((u0 + u1) / 2), en(u1)], (u) => 0.006 * Math.sin(Math.PI * Math.min(1, u + 0.05)) + 0.001, '#9a6847', 6, 30);
    });
    return [tubo(puntos, () => r, elegir(`tc-${i}`, ['#b98058', '#ad7650', '#c08a61']), 18, 22), ...tapa(0), ...tapa(6), ...vetas];
  });
  // postes a los lados y una cuerda que cuelga entre ellos
  const barandas = ([-1, 1] as const).flatMap((s) => {
    const zs = [-puente.largo + 0.06, puente.largo - 0.06]; // sin poste en medio: taparía a quien cruza
    const tope = (z: number) => suelo(0, z) + 0.34;
    const postes = zs.map((z) => tubo([V(s * 0.5, suelo(0, z) - 0.32, z), V(s * 0.505, suelo(0, z), z), V(s * 0.51, tope(z) + 0.05, z)], () => 0.036, '#9a6847', 12, 14));
    const cuerda = tubo([V(s * 0.51, tope(zs[0]), zs[0]), V(s * 0.53, tope(zs[0]) - 0.06, zs[0] / 2), V(s * 0.535, tope(zs[0]) - 0.075, 0), V(s * 0.53, tope(zs[0]) - 0.06, zs[1] / 2), V(s * 0.51, tope(zs[1]), zs[1])], () => 0.016, '#e8cf9d', 10, 40);
    return [...postes, cuerda];
  });
  return [...troncos, ...barandas];
};

const crearTerreno = () => {
  // malla apretada junto al puente (~2,5 cm) y ancha a lo lejos: el sendero y la orilla salen nítidos
  const g = new THREE.PlaneGeometry(2, 2, 540, 540).rotateX(-Math.PI / 2);
  const abrir = (u: number, medio: number) => medio * (0.26 * u + 0.74 * u ** 3);
  deformar(g, (p) => {
    const [x, z] = [abrir(p.x, 18), abrir(p.z, 21) - 1];
    p.set(x, terreno(x, z), z);
  });
  const [hierba, sol, tierra, lecho] = ['#a9d47c', '#d9e58f', '#d8b988', '#86b7bf'].map((c) => new THREE.Color(c));
  return pintar(g, (p) => {
    const d = Math.abs(p.z - cauce(p.x));
    // manchas de luz en el prado, sendero de tierra hasta el puente y orillas de arena
    const mancha = 0.5 + 0.5 * Math.sin(p.x * 1.1 + 0.6 * Math.sin(p.z * 1.7)) * Math.cos(p.z * 0.9 + 0.8);
    const c = hierba.clone().lerp(sol, 0.75 * mancha);
    const eje = p.z < 0 ? -0.5 * suave(-1.4, -4, p.z) - 0.5 * suave(-4, -9, p.z) : 0.35 * suave(1.2, 4, p.z);
    const camino = suave(0.42, 0.37, Math.abs(p.x - eje) + 0.035 * Math.sin(p.z * 5) + 0.018 * Math.sin(p.z * 13 + 1));
    c.lerp(tierra, 0.9 * camino);
    c.lerp(tierra, 0.9 * suave(arroyo.medio + 0.2, arroyo.medio + 0.15, d + 0.03 * Math.sin(p.x * 7) + 0.015 * Math.sin(p.x * 17)));
    return c.lerp(lecho, suave(arroyo.medio - 0.02, arroyo.medio - 0.14, d));
  });
};

const cieloTextura = ({arriba, abajo}: {arriba: string; abajo: string}) => {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, arriba);
  g.addColorStop(0.62, abajo);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

export type Bosque = {escena: THREE.Scene; aplicar: (t: number, noche?: boolean) => void};

export const crearBosque = (): Bosque => {
  const escena = new THREE.Scene();
  const cielos = [cieloTextura(a.cielo), cieloTextura(a.noche.cielo)];
  const niebla = new THREE.Fog(a.niebla.color, a.niebla.cerca, a.niebla.lejos);
  escena.fog = niebla;

  // --- luz de la mañana: sol cálido con sombra y relleno azulado
  const sol = new THREE.DirectionalLight(a.luz.sol, a.luz.intensidad);
  sol.position.set(...a.luz.direccion).multiplyScalar(2);
  sol.position.z -= 1.5;
  sol.target.position.set(0, 0, -1.5);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  Object.assign(sol.shadow.camera, {left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 24});
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.02;
  sol.shadow.radius = 5;
  sol.shadow.intensity = a.luz.sombraProyectada;
  const relleno = new THREE.HemisphereLight(a.luz.cielo, a.luz.rebote, a.luz.relleno);
  escena.add(sol, sol.target, relleno);

  const pintado = material(null, a.contorno.escenario);
  const lejano = material(null, 0);
  const sinLinea = material(null, 0);
  escena.add(malla(crearTerreno(), sinLinea));

  // --- fondo: colinas y arboleda, sin línea (la distancia la borra) y cada vez más azul
  const colinas = [
    [-7, -17, 6.5, 3.4, '#b9d9c4'], [5, -19, 8, 4.6, '#a9cfd0'], [-1.5, -21, 7, 5.4, '#b4d5dc'], [11, -16, 6, 3.2, '#bddcc0'], [-13, -19, 6, 4.4, '#a9cfd0'],
  ] as const;
  const fondo: THREE.BufferGeometry[] = colinas.map(([x, z, rx, ry, c]) => pintar(esfera(rx, ry, 3, 40), c).translate(x, -0.2, z));
  const verdes = ['#8cc17c', '#7bb58a', '#a8cc78', '#93c9a0'] as const;
  for (let i = 0; i < 26; i++) {
    const x = -10 + i * 0.8 + azar(`fx-${i}`, -0.3, 0.3);
    const z = -9.5 - azar(`fz-${i}`, 0, 3.5);
    const h = azar(`fh-${i}`, 1.7, 3.1);
    fondo.push(...(azar(`ft-${i}`) < 0.45 ? pino(`f${i}`, x, z, h, elegir(`fp-${i}`, ['#6fae8e', '#7db896'])) : arbolRedondo(`f${i}`, x, z, h, elegir(`fc-${i}`, verdes))));
  }
  escena.add(malla(fundir(fondo), lejano));

  // --- plano medio: árboles que enmarcan, setas y piedras
  const medio = [
    ...arbolRedondo('m1', -2.5, -4.9, 3.4, '#86c06f'),
    ...pino('m2', 2.35, -5.0, 3.3, '#66ab86'),
    ...arbolRedondo('m3', 1.55, -6.9, 2.6, '#f0c35a'),
    ...pino('m4', -1.35, -7.4, 2.7, '#78b892'),
    ...arbolRedondo('m5', 3.7, -3.4, 2.9, '#9acb74'),
    ...arbolRedondo('m6', -3.9, -3.3, 2.7, '#a3cf7d'),
    ...seta('s1', -1.02, -2.25, 0.36, '#ec6a57'),
    ...seta('s2', -1.3, -2.0, 0.22, '#f0876a'),
    ...seta('s3', 1.15, -2.95, 0.32, '#ec6a57'),
    ...seta('s4', 1.42, -2.72, 0.2, '#f0876a'),
    ...seta('s5', -1.35, 1.75, 0.3, '#ec6a57'),
    piedra('p1', 0.98, 0.02, -1.55, 0.2),
    piedra('p2', 1.3, 0.0, -1.32, 0.13),
    piedra('p3', -0.95, 0.0, 1.3, 0.17),
    ...[[-1.25, -0.2, 0.17], [0.95, 0.35, 0.15], [1.7, -0.1, 0.21], [-0.8, 0.42, 0.1], [-2.1, 0.1, 0.2], [2.5, 0.3, 0.16]].map(([x, z, r], i) => piedra(`r${i}`, x, arroyo.agua + r * 0.15, cauce(x) + z * 0.8, r)),
    ...crearPuente(),
  ];
  const tonos = ['#f2799b', '#ff9f5a', '#f7c1d3', '#ffffff', '#b98be0', '#ff7f6e'] as const;
  for (let i = 0; i < 74; i++) {
    // el prado de flores está en la orilla de aquí, a los lados del sendero
    const x = azar(`flx-${i}`, 0.5, 2.6) * (i % 2 ? 1 : -1) + 0.25;
    const z = azar(`flz-${i}`, 1.35, 3.3);
    medio.push(...flor(`fl${i}`, x, z, azar(`flh-${i}`, 0.2, 0.46), elegir(`flc-${i}`, tonos)));
  }
  // más apretadas donde cae la bufanda
  for (let i = 0; i < 16; i++) medio.push(...flor(`fb${i}`, azar(`fbx-${i}`, 0.55, 1.5), azar(`fbz-${i}`, 1.3, 1.85), azar(`fbh-${i}`, 0.24, 0.4), elegir(`fbc-${i}`, tonos)));
  for (let i = 0; i < 26; i++) {
    const x = azar(`gx-${i}`, -3.2, 3.2);
    const z = azar(`gz-${i}`, -5.2, -1.5);
    if (Math.abs(x) > 0.75) medio.push(...flor(`g${i}`, x, z, azar(`gh-${i}`, 0.12, 0.24), elegir(`gc-${i}`, tonos)));
  }
  for (let i = 0; i < 150; i++) {
    const x = azar(`mx-${i}`, -3.8, 3.8);
    const z = azar(`mz-${i}`, -6, 3.2);
    if (Math.abs(z - cauce(x)) > arroyo.medio + 0.24 && Math.abs(x) > 0.62) medio.push(...mata(`mt${i}`, x, z, azar(`mh-${i}`, 0.09, 0.2)));
  }
  escena.add(malla(fundir(medio), pintado));

  // --- nubes
  const nubes = [[-3.2, 7.2, -20, 1.2], [3.4, 8.6, -22, 1.5], [0.2, 10.4, -23, 1]] as const;
  const nubesDia = malla(fundir(nubes.flatMap(([x, y, z, r], i) => [0, 1, 2, 3].map((k) => pintar(esfera(r * azar(`n${i}${k}`, 0.7, 1.1), r * 0.55, r * 0.5, 24), '#ffffff').translate(x + (k - 1.5) * r * 0.9, y + (k % 2) * r * 0.25, z)))), plano('#ffffff', {fog: false}), [0, 0, 0], false);
  escena.add(nubesDia);

  // --- agua: lámina translúcida, ondas claras que bajan por el cauce y gotas que saltan junto a las piedras
  const agua = new THREE.PlaneGeometry(30, 2.6, 400, 90).rotateX(-Math.PI / 2);
  deformar(agua, (p) => void p.set(p.x, arroyo.agua, p.z + cauce(p.x)));
  pintar(agua, (p) => new THREE.Color('#5fb4d6').lerp(new THREE.Color('#9fdbe6'), suave(0.35, 0.75, Math.abs(p.z - cauce(p.x)))).lerp(new THREE.Color('#ffffff'), 0.85 * suave(0.76, 0.79, Math.abs(p.z - cauce(p.x)) + 0.018 * Math.sin(p.x * 9) + 0.01 * Math.sin(p.x * 23))));
  escena.add(malla(agua, material(null, 0, {transparent: true, opacity: 0.86})));
  const espuma = plano('#f3fdff', {transparent: true, opacity: 0.85});
  const ondas = Array.from({length: 54}, (_, i) => {
    const o = malla(esfera(1, 0.004, 0.016, 12), espuma, [0, 0, 0], false);
    escena.add(o);
    return {o, x: azar(`ox-${i}`, 0, 9), z: azar(`oz-${i}`, -0.66, 0.66), largo: azar(`ol-${i}`, 0.07, 0.24), v: azar(`ov-${i}`, 0.55, 0.95)};
  });
  const gotas = Array.from({length: 16}, (_, i) => {
    const o = malla(esfera(0.022, 0.026, 0.022, 10), material('#d9f5ff', 0.0014), [0, 0, 0], false);
    escena.add(o);
    return {o, x: [-1.25, 0.95, 1.7, -0.8][i % 4], z: [-0.16, 0.28, -0.08, 0.34][i % 4], periodo: azar(`gp-${i}`, 0.7, 1.2), fase: azar(`gf-${i}`), ang: azar(`ga-${i}`, 0, Math.PI * 2), alto: azar(`gl-${i}`, 0.12, 0.3)};
  });

  // --- mariposas sobre las flores: dos alas que se abren y cierran alrededor del cuerpo
  const mariposas = ([['#ff9f5a', -0.75, 0.8, 1.7], ['#b98be0', 1.45, 0.95, 1.5], ['#f7d35a', -1.7, 0.6, 1.6], ['#f2799b', -1.3, 0.7, 2.2], ['#7fc4e8', 1.75, 0.6, 2.35]] as const).map(([color, x, y, z], i) => {
    const g = new THREE.Group();
    const alas = [-1, 1].map((s) => {
      const ala = malla(fundir([pintar(esfera(0.04, 0.003, 0.034, 16).translate(s * 0.038, 0, -0.018), color), pintar(esfera(0.028, 0.003, 0.026, 16).translate(s * 0.028, 0, 0.024), color)]), material(null, 0.0012), [0, 0, 0], false);
      g.add(ala);
      return {ala, s};
    });
    g.add(malla(esfera(0.007, 0.007, 0.036, 10), plano('#4a2c2a'), [0, 0, 0], false));
    escena.add(g);
    return {g, alas, x, y, z, fase: azar(`mf-${i}`, 0, 6)};
  });

  // --- noche: luciérnagas sobre las flores
  const deNoche = new THREE.Group();
  const brillo = document.createElement('canvas');
  brillo.width = brillo.height = 64;
  const ctx = brillo.getContext('2d')!;
  const halo = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  [[0, 1], [0.16, 0.9], [0.3, 0.3], [1, 0]].forEach(([u, k]) => halo.addColorStop(u, `rgba(255,232,130,${k})`));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 64, 64);
  const chispa = new THREE.CanvasTexture(brillo);
  const luciernagas = Array.from({length: 26}, (_, i) => ({
    o: malla(new THREE.PlaneGeometry(0.17, 0.17), plano('#ffffff', {map: chispa, transparent: true, depthWrite: false, fog: false}), [0, 0, 0], false),
    x: azar(`lx-${i}`, -2, 2.4), y: azar(`ly-${i}`, 0.25, 1.9), z: azar(`lz-${i}`, -1.6, 2.6), f: azar(`lf-${i}`, 0, 6),
  }));
  deNoche.add(...luciernagas.map((l) => l.o));
  escena.add(deNoche);
  const {noche: oscuro} = a;
  const [tono, tonoLuna] = [new THREE.Color(), new THREE.Color()];

  return {
    escena,
    aplicar: (t, noche = false) => {
      // cuánta noche hay: en la toma caben dos, con un día fugaz entre ellas, y las sombras giran deprisa
      const k = noche ? 1 - 0.8 * Math.exp(-(((t - 1.8) / 0.3) ** 2)) : 0;
      const entre = (dia: string, luna: string) => tono.set(dia).lerp(tonoLuna.set(luna), k);
      escena.background = cielos[k > 0.5 ? 1 : 0];
      niebla.color.copy(entre(a.niebla.color, oscuro.niebla));
      sol.color.copy(entre(a.luz.sol, oscuro.luz.sol));
      sol.intensity = a.luz.intensidad + (oscuro.luz.intensidad - a.luz.intensidad) * k;
      sol.position.x = 2 * a.luz.direccion[0] * (noche ? Math.cos(0.8 * t) : 1);
      relleno.color.copy(entre(a.luz.cielo, oscuro.luz.cielo));
      relleno.groundColor.copy(entre(a.luz.rebote, oscuro.luz.rebote));
      relleno.intensity = a.luz.relleno + (oscuro.luz.relleno - a.luz.relleno) * k;
      deNoche.visible = noche;
      nubesDia.visible = !noche;
      espuma.color.copy(entre('#f3fdff', oscuro.espuma));
      mariposas.forEach(({g}) => (g.visible = !noche));
      if (noche) {
        luciernagas.forEach(({o, x, y, z, f}) => {
          o.position.set(x + 0.3 * Math.sin(0.7 * t + f), y + 0.16 * Math.sin(1.1 * t + 2 * f), z + 0.2 * Math.cos(0.8 * t + f));
          o.scale.setScalar(k * (0.35 + 0.65 * Math.max(0, Math.sin(1.7 * t + 3 * f))) + 0.001);
        });
      }
      for (const {g, alas, x, y, z, fase} of mariposas) {
        const s = 0.8 * t + fase;
        g.position.set(x + 0.28 * Math.sin(s), y + 0.09 * Math.sin(2.7 * s) + 0.02 * Math.sin(t * 13 + fase), z + 0.2 * Math.sin(1.6 * s + 1));
        g.rotation.set(0.5, Math.atan2(-Math.cos(s) * 0.28, -0.32 * Math.cos(1.6 * s + 1)), 0, 'YXZ');
        for (const {ala, s: lado} of alas) ala.rotation.z = lado * (0.15 + 1.1 * Math.abs(Math.sin(t * 9 + fase)));
      }
      for (const {o, x, z, largo, v} of ondas) {
        const px = ((x + t * v) % 9) - 4.5;
        const borde = suave(0, 0.6, Math.min(px + 4.5, 4.5 - px));
        o.position.set(px, arroyo.agua + 0.008, cauce(px) + z + 0.02 * Math.sin(t * 2.4 + x * 3));
        o.scale.set(Math.max(0.001, largo * borde * (0.85 + 0.15 * Math.sin(t * 3 + x * 5))), 1, 1);
        o.rotation.y = -Math.atan(0.24 * Math.cos(px * 0.75) - 0.04 * px);
      }
      for (const {o, x, z, periodo, fase, ang, alto} of gotas) {
        const u = (t / periodo + fase) % 1;
        o.position.set(x + Math.cos(ang) * 0.16 * u, arroyo.agua + 4 * alto * u * (1 - u), cauce(x) + z + Math.sin(ang) * 0.12 * u);
        o.scale.setScalar(0.4 + 0.6 * Math.sin(Math.PI * u));
      }
    },
  };
};
