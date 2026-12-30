// Los lugares de Entre Líneas sin olas: el camino a Atenas, el pórtico, la librería, el muelle y la caverna. Todo con el material
// `silueta` y en metros reales; la luz llega del fondo (−z) y la cámara mira hacia allí. Las alturas de lo que se pisa
// son las de mapa.ts (`pisoDe`).
import {random} from 'remotion';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {FINAL, n, RUIDO, silueta, UNIFORMES, type Luz} from './contraluz.ts';
import {crearBarca, crearAnfora} from './figuras.ts';
import {BOCA, ESCALON, MUELLE, PARED, pisoDe, senda} from './mapa.ts';
import {crearTubo, deformar, esfera, malla, pintar, plano, suave} from './piezas.ts';
import {flotar} from './posesMar.ts';

/** `seg`: segundo de la toma; `llama`: intensidad de la lámpara; `entra`: alguien cruza la puerta en esta toma. */
export type Decorado3D = {grupo: THREE.Group; aplicar?: (d: {t: number; seg: number; fuerza: number; llama: number; entra: boolean; camara: THREE.Camera}) => void};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const azar = (s: string, min = 0, max = 1) => min + random(`tierra-${s}`) * (max - min);
const tono = (a: string, b: string, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, k)));

const COLOR = {marmol: '#cfc4b0', marmolSombra: '#8f8778', tierra: '#b49a76', hierba: '#77744f', hierbaSeca: '#a3935f', roca: '#7d7569', tronco: '#4c4036', hoja: '#5b6347', cipres: '#3c4a38', piedra: '#9a8d7c', muro: '#a98a68', madera: '#6b4a33', maderaOscura: '#3b281c', papiro: '#d8c08d', barro: '#a65f3c'};

/** Junta geometrías pintadas en una sola malla: muchas piezas, un solo dibujo. */
const unir = (m: THREE.Material, piezas: THREE.BufferGeometry[]) => {
  const o = malla(mergeGeometries(piezas.map((g) => (g.index ? g.toNonIndexed() : g))), m);
  o.frustumCulled = false;
  return o;
};
const caja = (ancho: number, alto: number, fondo: number, [x, y, z]: [number, number, number], color: string) => pintar(new THREE.BoxGeometry(ancho, alto, fondo).translate(x, y, z), color);

/** Columna dórica: estrías, un poco de panza y capitel. `y`: su base. */
const columna = (x: number, y: number, z: number, alto: number, r: number, estrias = true) => {
  const fuste = new THREE.CylinderGeometry(1, 1, 1, estrias ? 120 : 14, 14, true);
  deformar(fuste, (p) => {
    const v = p.y + 0.5;
    const a = Math.atan2(p.z, p.x);
    const radio = r * (1 - 0.2 * v ** 1.5) * (estrias ? 1 - 0.06 * (1 - Math.abs(Math.sin(a * 10))) ** 2 : 1);
    p.set(x + Math.cos(a) * radio, y + v * (alto - r), z + Math.sin(a) * radio);
  });
  pintar(fuste, (p) => tono(COLOR.marmol, COLOR.marmolSombra, 0.25 + 0.3 * Math.sin(p.y * 2.3 + x) * Math.sin(p.y * 0.9)));
  const collar = pintar(new THREE.CylinderGeometry(r * 1.32, r * 0.8, r * 0.55, 32, 1, true).translate(x, y + alto - r * 0.75, z), COLOR.marmol);
  return [fuste, collar, caja(r * 2.75, r * 0.5, r * 2.75, [x, y + alto - r * 0.25, z], COLOR.marmol)];
};

/** Hojas sueltas: tiras finas repartidas al azar por `donde`, que rompen la silueta de las copas y del suelo. */
const hojas = (cuantas: number, ancho: number, largo: number, color: (i: number) => THREE.Color, donde: (i: number) => {p: THREE.Vector3; giro: [number, number, number]; k?: number} | null) => {
  const g: THREE.BufferGeometry[] = [];
  for (let i = 0; i < cuantas; i++) {
    const d = donde(i);
    if (!d) continue;
    const h = new THREE.PlaneGeometry(ancho, largo * (d.k ?? 1), 1, 2).translate(0, (largo * (d.k ?? 1)) / 2, 0);
    const pos = h.getAttribute('position');
    pos.setX(4, 0); // acaba en punta
    pos.setX(5, 0);
    pos.setX(0, 0);
    pos.setX(1, 0);
    h.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...d.giro)));
    g.push(pintar(h.translate(d.p.x, d.p.y, d.p.z), () => color(i)));
  }
  return g;
};

/** Sierras lejanas: el perfil del horizonte, que la niebla aclara. */
const sierra = (m: THREE.Material, z: number, alto: number, semilla: number, color: string, y0 = -6) => {
  const g = new THREE.PlaneGeometry(700, 1, 160, 1);
  deformar(g, (p) => {
    const cima = alto * (0.55 + 0.3 * Math.sin(p.x * 0.013 + semilla) + 0.16 * Math.sin(p.x * 0.037 + semilla * 2) + 0.05 * Math.sin(p.x * 0.11 + semilla * 3));
    p.set(p.x, p.y > 0 ? y0 + Math.max(2, cima) : y0 - 12, z);
  });
  return malla(pintar(g, color), m);
};

// --- camino a Atenas --------------------------------------------------------------------------------------------------

const crearAcropolis = (m: THREE.Material) => {
  const roca = new THREE.CylinderGeometry(1, 1.3, 1, 90, 16);
  deformar(roca, (p) => {
    const a = Math.atan2(p.z, p.x);
    const risco = 1 + 0.07 * Math.sin(a * 7 + 1) + 0.05 * Math.sin(a * 17 + p.y * 6) + 0.03 * Math.sin(a * 31 + p.y * 13);
    p.set(p.x * 40 * risco, p.y * 30 + (p.y > 0.4 ? 1.2 * Math.sin(a * 5) : 0), p.z * 24 * risco);
  });
  pintar(roca, (p) => tono(COLOR.roca, COLOR.hierba, 0.3 + 0.4 * Math.sin(p.y * 0.8 + p.x * 0.3)));
  const templo = [caja(33, 1.6, 20, [0, 15.6, 0], COLOR.marmol)];
  for (let i = 0; i < 8; i++) for (const z of [8.6, -8.6]) templo.push(...columna(-14.7 + i * 4.2, 16.4, z, 10.4, 0.95, false));
  for (let i = 1; i < 5; i++) for (const x of [-14.7, 14.7]) templo.push(...columna(x, 16.4, 8.6 - i * 4.3, 10.4, 0.95, false));
  templo.push(caja(31.6, 3, 19, [0, 28.3, 0], COLOR.marmol));
  const fronton = new THREE.Shape([new THREE.Vector2(-16.4, 0), new THREE.Vector2(16.4, 0), new THREE.Vector2(0, 4.3)]);
  templo.push(pintar(new THREE.ExtrudeGeometry(fronton, {depth: 19, bevelEnabled: false}).translate(0, 29.8, -9.5), COLOR.marmol));
  const g = new THREE.Group();
  g.add(malla(roca, m), unir(m, templo));
  return g;
};

const crearCamino = (luz: Luz): Decorado3D => {
  const m = silueta(luz);
  const grupo = new THREE.Group();
  const piso = pisoDe.camino;
  const suelo = new THREE.PlaneGeometry(1, 1, 240, 260).rotateX(-Math.PI / 2);
  deformar(suelo, (p) => {
    const x = Math.sign(p.x) * (Math.abs(p.x) * 2) ** 2 * 60;
    const z = 14 - (0.5 - p.z) ** 1.7 * 90;
    p.set(x, piso(x, z), z);
  });
  pintar(suelo, ({x, z}) => {
    const d = Math.abs(x - senda(z)) + 0.16 * Math.sin(z * 3.1 + x) + 0.1 * Math.sin(z * 7.3);
    const tierra = tono(COLOR.tierra, COLOR.roca, 0.18 + 0.2 * Math.sin(z * 5 + x * 9) * Math.sin(x * 13));
    return tierra.lerp(tono(COLOR.hierba, COLOR.hierbaSeca, 0.5 + 0.5 * Math.sin(x * 1.7 + z) * Math.sin(z * 1.1)), suave(0.62, 0.95, d));
  });
  grupo.add(malla(suelo, m));

  const fuera = (i: number, cerca: number, lejos: number) => {
    const z = 5 - azar(`hz${i}`) ** 1.3 * 40;
    const x = senda(z) + (azar(`hl${i}`) < 0.5 ? -1 : 1) * (cerca + azar(`hx${i}`) ** 1.8 * lejos);
    return V(x, piso(x, z) - 0.03, z);
  };
  grupo.add(unir(m, hojas(5200, 0.022, 0.34, (i) => tono(COLOR.hierbaSeca, COLOR.hierba, azar(`hc${i}`)), (i) => ({p: fuera(i, 0.72, 9), giro: [azar(`ha${i}`, -0.5, 0.5), azar(`hb${i}`, 0, 6.3), azar(`hd${i}`, -0.45, 0.45)], k: azar(`hk${i}`, 0.5, 1.5)}))));
  const piedras = Array.from({length: 46}, (_, i) => {
    const p = fuera(i + 9000, i % 3 ? 0.65 : 0.2, 5);
    const r = azar(`pr${i}`, 0.04, i % 7 ? 0.14 : 0.4);
    return pintar(deformar(esfera(r, r * 0.6, r * 0.85, 9), (q) => q.multiplyScalar(1 + 0.16 * Math.sin(q.x * 40 + i) + 0.12 * Math.sin(q.z * 33 + i))).translate(p.x, p.y + r * 0.2, p.z), COLOR.roca);
  });
  grupo.add(unir(m, piedras));

  const olivo = (id: string, x: number, z: number, s: number) => {
    const y = piso(x, z) - 0.1;
    const copa = V(x + azar(`${id}l`, -0.4, 0.4) * s, y + 2.5 * s, z);
    for (const [k, r] of [[0, 0.2], [1, 0.12], [2, 0.12]] as const) {
      const punta = copa.clone().add(V((k - 1) * 0.65 * s, (0.1 + 0.25 * k) * s, azar(`${id}t${k}`, -0.4, 0.4) * s));
      const t = crearTubo(m, (u) => r * s * (1 - 0.6 * u) * (1 + 0.12 * Math.sin(u * 21)), {color: () => COLOR.tronco, lados: 9, anillos: 20});
      t.poner([V(x + (k - 1) * 0.05 * s, y, z), V(x + 0.18 * s * Math.sin(k * 2 + 1), y + 0.8 * s, z), V(x - 0.1 * s + (k - 1) * 0.3 * s, y + 1.6 * s, z), punta]);
      grupo.add(t.malla);
    }
    const bolas = Array.from({length: 13}, (_, i) => copa.clone().add(V(azar(`${id}x${i}`, -1.35, 1.35) * s, azar(`${id}y${i}`, -0.45, 0.85) * s, azar(`${id}z${i}`, -0.8, 0.8) * s)));
    const color = (i: number) => tono(COLOR.hoja, COLOR.cipres, azar(`${id}c${i}`));
    grupo.add(unir(m, [
      ...bolas.map((b, i) => pintar(deformar(esfera(0.52 * s, 0.4 * s, 0.5 * s, 14), (q) => q.multiplyScalar(1 + 0.14 * Math.sin(q.x * 17 / s + i) * Math.sin(q.y * 19 / s))).translate(b.x, b.y, b.z), () => color(i))),
      ...hojas(620, 0.05 * s, 0.2 * s, color, (i) => {
        const [a, h] = [azar(`${id}ha${i}`, 0, 6.3), azar(`${id}hh${i}`, -1, 1)];
        const w = Math.sqrt(1 - h * h);
        return {p: bolas[i % bolas.length].clone().add(V(Math.cos(a) * w * 0.52 * s, h * 0.4 * s, Math.sin(a) * w * 0.5 * s)), giro: [azar(`${id}g${i}`, -1.6, 1.6), a, azar(`${id}q${i}`, -1.6, 1.6)]};
      }),
    ]));
  };
  const cipres = (id: string, x: number, z: number, alto: number) => {
    const y = piso(x, z) - 0.2;
    const r = (v: number) => alto * 0.105 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * v) ** 0.72) ** 0.8;
    const cuerpo = pintar(deformar(new THREE.CylinderGeometry(1, 1, 1, 22, 30, true), (p) => {
      const [v, a] = [p.y + 0.5, Math.atan2(p.z, p.x)];
      const k = r(v) * (1 + 0.14 * Math.sin(a * 5 + v * 24) + 0.08 * Math.sin(a * 9 - v * 41));
      p.set(x + Math.cos(a) * k, y + v * alto, z + Math.sin(a) * k);
    }), COLOR.cipres);
    grupo.add(unir(m, [cuerpo, ...hojas(420, 0.07, 0.38, () => new THREE.Color(COLOR.cipres), (i) => {
      const [v, a] = [azar(`${id}v${i}`, 0.02, 0.97), azar(`${id}a${i}`, 0, 6.3)];
      return {p: V(x + Math.cos(a) * r(v), y + v * alto, z + Math.sin(a) * r(v)), giro: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]};
    })]));
  };
  olivo('o1', -3.1, -3.2, 1.15);
  olivo('o2', 3.7, -9, 1.3);
  olivo('o3', -5.4, -13, 1.2);
  cipres('c1', -3.3, -19, 7);
  cipres('c2', -4.7, -21, 8.4);
  cipres('c3', 4.6, -23, 6.4);

  const roca = crearAcropolis(m);
  roca.position.set(16, 3, -205);
  roca.rotation.y = -0.32;
  grupo.add(roca, sierra(m, -300, 22, 1.4, COLOR.roca), sierra(m, -240, 9, 4.1, COLOR.hierba));
  return {grupo};
};

// --- pórtico ----------------------------------------------------------------------------------------------------------

const crearPortico = (luz: Luz): Decorado3D => {
  const m = silueta(luz);
  const grupo = new THREE.Group();
  const {alto, fondo} = ESCALON;
  const alzado = 3 * alto;
  const piezas: THREE.BufferGeometry[] = [];
  // escalones en sillares, con un punto de color distinto cada uno
  for (let k = 0; k < 3; k++) {
    const z = k * fondo;
    for (let i = -9; i < 9; i++) {
      const x = i * 1.5 + (k % 2 ? 0.7 : 0);
      piezas.push(pintar(new THREE.BoxGeometry(1.485, alto, k ? fondo : 12).translate(x + 0.75, alzado - alto * (k + 0.5), k ? z - fondo / 2 : -6), () => tono(COLOR.marmol, COLOR.marmolSombra, 0.1 + 0.4 * azar(`s${k}${i}`))));
    }
  }
  for (const x of [-7.65, -4.65, -1.65, 1.65, 4.65, 7.65]) piezas.push(...columna(x, alzado, -1.15, 8.2, 0.62));
  for (const x of [-4.65, -1.65, 1.65, 4.65]) piezas.push(...columna(x, alzado, -7.4, 8.2, 0.62));
  piezas.push(caja(20, 1.5, 1.5, [0, alzado + 8.95, -1.15], COLOR.marmol), caja(20, 1.5, 1.5, [0, alzado + 8.95, -7.4], COLOR.marmolSombra));
  // plaza de losas
  for (let i = -7; i < 7; i++) for (let k = 0; k < 9; k++) piezas.push(pintar(new THREE.BoxGeometry(1.585, 0.2, 1.585).translate(i * 1.6 + (k % 2 ? 0.8 : 0), -0.1, 1.8 + k * 1.6), () => tono(COLOR.piedra, COLOR.marmolSombra, azar(`l${i}${k}`))));
  grupo.add(unir(m, piezas), sierra(m, -150, 20, 2.2, COLOR.roca, -4), sierra(m, -90, 7, 5.3, COLOR.cipres, -4));
  return {grupo};
};

// --- plaza de Diógenes --------------------------------------------------------------------------------------------------

/** Una plaza abierta al horizonte, casi vacía: lo que importa es el sol que sale al fondo. */
const crearPlaza = (luz: Luz): Decorado3D => {
  const m = silueta(luz);
  const grupo = new THREE.Group();
  const piezas: THREE.BufferGeometry[] = [];
  for (let i = -9; i < 9; i++) for (let k = 0; k < 17; k++) {
    // losas desgastadas: ninguna queda igual de alta, y las del borde faltan
    if (k > 12 && azar(`pz${i}${k}`) < (k - 12) * 0.22) continue;
    piezas.push(pintar(new THREE.BoxGeometry(1.57, 0.2, 1.57).translate(i * 1.6 + (k % 2 ? 0.8 : 0), -0.1 - azar(`ph${i}${k}`, 0, 0.018), 9 - k * 1.6), () => tono(COLOR.piedra, COLOR.marmolSombra, azar(`pl${i}${k}`))));
  }
  const tierra = new THREE.PlaneGeometry(260, 190, 90, 90).rotateX(-Math.PI / 2);
  deformar(tierra, (p) => p.set(p.x, -0.07 - 0.12 * suave(-14, -40, p.z - 80) + 0.25 * suave(-20, -50, p.z - 80) * Math.sin(p.x * 0.2) * Math.sin(p.z * 0.17), p.z - 80));
  grupo.add(malla(pintar(tierra, ({x, z}) => tono(COLOR.tierra, COLOR.hierba, 0.5 + 0.4 * Math.sin(x * 0.7) * Math.sin(z * 0.5))), m));
  // lo que queda de un pórtico, a la derecha; a la izquierda, una columna rota y sus tambores
  for (const x of [4.3, 7.1, 9.9]) piezas.push(...columna(x, 0, -13, 6.4, 0.5));
  piezas.push(caja(8.4, 0.9, 1.2, [7.1, 6.85, -13], COLOR.marmol), caja(8.4, 0.35, 1.8, [7.1, 0.1, -13], COLOR.marmolSombra));
  piezas.push(...columna(-4.4, 0, -9.5, 3.1, 0.48).slice(0, 1), caja(1.5, 0.3, 1.5, [-4.4, 0.1, -9.5], COLOR.marmolSombra));
  for (const [x, z, r] of [[-3.0, -8.4, 1.1], [-5.7, -7.4, 0.8]] as const) piezas.push(pintar(new THREE.CylinderGeometry(0.44, 0.44, 0.7, 40).rotateX(Math.PI / 2).rotateY(r).translate(x, 0.42, z), COLOR.marmol));
  // el pueblo y unos cipreses en el horizonte
  for (let i = 0; i < 60; i++) {
    const [w, h] = [azar(`qw${i}`, 2.6, 5), azar(`qh${i}`, 1.8, 3)];
    const casa = deformar(new THREE.BoxGeometry(w, h, 4, 2), (p) => p.y > 0 && Math.abs(p.x) < 0.01 && (p.y += w * 0.17));
    piezas.push(pintar(casa.translate(-60 + i * 2.1 + azar(`qx${i}`, -1, 1), h / 2 - 0.8 + (i % 3) * 0.9, -74 - (i % 3) * 5), () => tono(COLOR.marmol, COLOR.muro, azar(`qc${i}`))));
  }
  for (const [x, z, h] of [[-13, -46, 7], [-15, -48, 9], [11, -52, 8], [13.4, -50, 6.5], [-27, -60, 9]] as const) piezas.push(pintar(deformar(new THREE.ConeGeometry(h * 0.13, h, 16, 14).translate(0, h / 2, 0), (p) => void ((p.x *= 1 + 0.25 * Math.sin(p.y * 5)), (p.z *= 1 + 0.25 * Math.cos(p.y * 4)))).translate(x, -0.3, z), COLOR.cipres));
  grupo.add(unir(m, piezas), sierra(m, -190, 15, 2.2, COLOR.roca, -4), sierra(m, -130, 6, 5.3, COLOR.cipres, -4));
  return {grupo};
};

// --- librería ---------------------------------------------------------------------------------------------------------

const PUERTA = {x: 0.55, ancho: 1.25, alto: 2.45, z: -3};
const LAMPARA = V(-0.37, 1.12, 0.0);

const crearLibreria = (luz: Luz): Decorado3D => {
  const m = silueta(luz, {interior: true});
  const grupo = new THREE.Group();
  const piezas: THREE.BufferGeometry[] = [];
  // pared del fondo con el hueco de la puerta, en arco
  const {x: px, ancho, alto, z: pz} = PUERTA;
  const pared = new THREE.Shape([new THREE.Vector2(-4, 0), new THREE.Vector2(4, 0), new THREE.Vector2(4, 4.2), new THREE.Vector2(-4, 4.2)]);
  const hueco = new THREE.Path();
  hueco.moveTo(px - ancho / 2, 0);
  hueco.lineTo(px - ancho / 2, alto - ancho / 2);
  hueco.absarc(px, alto - ancho / 2, ancho / 2, Math.PI, 0, true);
  hueco.lineTo(px + ancho / 2, 0);
  hueco.lineTo(px - ancho / 2, 0);
  pared.holes.push(hueco);
  piezas.push(pintar(new THREE.ExtrudeGeometry(pared, {depth: 0.5, bevelEnabled: false, curveSegments: 24}).translate(0, 0, pz - 0.5), ({x, y}) => tono(COLOR.muro, COLOR.piedra, 0.3 + 0.3 * Math.sin(x * 5 + Math.floor(y * 3) * 2) * Math.sin(y * 9))));
  piezas.push(caja(8, 0.2, 9, [0, -0.1, 0], COLOR.muro), caja(0.3, 4.4, 9, [-2.75, 2.1, 0], COLOR.muro), caja(0.3, 4.4, 9, [2.75, 2.1, 0], COLOR.muro), caja(8, 0.2, 9, [0, 3.9, 0], COLOR.maderaOscura));
  for (let i = 0; i < 5; i++) piezas.push(caja(6, 0.2, 0.2, [0, 3.65, -2.6 + i * 1.3], COLOR.maderaOscura));

  // estantes: casillas llenas de rollos vistos de frente
  const rollo = (x: number, y: number, z: number, r: number, largo: number, id: string, lado = false) => {
    const g = new THREE.CylinderGeometry(r, r, largo, 11, 1).rotateX(Math.PI / 2);
    if (lado) g.rotateY(Math.PI / 2);
    return pintar(g.translate(x, y, z), () => tono(COLOR.papiro, COLOR.madera, 0.05 + 0.4 * azar(id)));
  };
  const estante = (x0: number, y0: number, columnas: number, filas: number, lado: boolean) => {
    const [w, h] = [0.52, 0.42];
    const poner = (a: number, y: number, b: number): [number, number, number] => (lado ? [-2.45 + b, y, a] : [a, y, pz + 0.18 + b]);
    for (let f = 0; f <= filas; f++) piezas.push(lado ? caja(0.36, 0.035, columnas * w, poner(x0 + (columnas * w) / 2, y0 + f * h, 0), COLOR.madera) : caja(columnas * w, 0.035, 0.36, poner(x0 + (columnas * w) / 2, y0 + f * h, 0), COLOR.madera));
    for (let c = 0; c <= columnas; c++) piezas.push(lado ? caja(0.36, filas * h, 0.035, poner(x0 + c * w, y0 + (filas * h) / 2, 0), COLOR.madera) : caja(0.035, filas * h, 0.36, poner(x0 + c * w, y0 + (filas * h) / 2, 0), COLOR.madera));
    for (let c = 0; c < columnas; c++) for (let f = 0; f < filas; f++) {
      const id = `${lado}${x0}${c}${f}`;
      const cuantos = Math.round(azar(id, 2, 9));
      for (let i = 0; i < cuantos; i++) {
        // apilados de tres en tres, como troncos
        const piso = Math.floor(i / 4);
        const r = 0.048 + 0.008 * azar(`${id}r${i}`);
        const [x, y, z] = poner(x0 + c * w + 0.09 + (i % 4) * 0.112 + (piso % 2) * 0.05, y0 + f * h + 0.07 + piso * 0.092, azar(`${id}z${i}`, 0, 0.07));
        piezas.push(rollo(x, y, z, r, 0.32, `${id}t${i}`, lado));
      }
    }
  };
  estante(-2.6, 0.25, 4, 7, false);
  estante(1.4, 0.25, 2, 7, false);
  estante(-2.4, 0.25, 6, 7, true);

  // mesa con rollos y la lámpara de aceite
  piezas.push(caja(1.35, 0.07, 0.72, [-0.72, 0.97, -0.3], COLOR.madera), ...[[-1.3, -0.58], [-0.14, -0.58], [-1.3, -0.02], [-0.14, -0.02]].map(([x, z]) => caja(0.08, 0.94, 0.08, [x, 0.47, z], COLOR.maderaOscura)));
  piezas.push(rollo(-1.16, 1.05, -0.22, 0.045, 0.42, 'm1'), rollo(-1.06, 1.05, -0.26, 0.042, 0.4, 'm2'), rollo(-1.11, 1.125, -0.24, 0.043, 0.38, 'm3'));
  piezas.push(pintar(esfera(0.085, 0.04, 0.07, 20).translate(LAMPARA.x - 0.05, 1.04, LAMPARA.z), COLOR.barro), pintar(esfera(0.05, 0.018, 0.026, 14).translate(LAMPARA.x + 0.035, 1.052, LAMPARA.z), COLOR.barro));
  grupo.add(unir(m, piezas));

  // hoja de la puerta: gira hacia dentro cuando alguien entra
  const hoja = new THREE.Group();
  hoja.position.set(px - ancho / 2, 0, pz + 0.02);
  const tablas = Array.from({length: 5}, (_, i) => caja(ancho / 5 - 0.012, alto, 0.06, [(i + 0.5) * (ancho / 5), alto / 2, 0], i % 2 ? COLOR.madera : COLOR.maderaOscura));
  hoja.add(unir(m, [...tablas, caja(ancho, 0.12, 0.09, [ancho / 2, 0.5, 0], COLOR.maderaOscura), caja(ancho, 0.12, 0.09, [ancho / 2, 1.8, 0], COLOR.maderaOscura)]));
  grupo.add(hoja);

  // haz de sol: el hueco de la puerta prolongado en la dirección de la luz, con polvo dentro; y su mancha en el suelo
  const uHaz = {value: 1};
  const luzSuma = (fragmento: string) =>
    new THREE.ShaderMaterial({
      uniforms: {...luz, uHaz}, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vP; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${UNIFORMES}${RUIDO} uniform float uHaz; varying vec3 vP; varying vec2 vUv; void main() { float k; ${fragmento} gl_FragColor = vec4(uSolColor * k * uHaz, 1.); }`,
    });
  const rumbo = V(-0.1, -0.5, 0.86); // hacia dónde entra el sol
  for (let i = 0; i < 9; i++) {
    // láminas paralelas dentro del hueco: juntas parecen un volumen
    const x = px - ancho / 2 + ((i + 0.5) * ancho) / 9;
    const g = new THREE.PlaneGeometry(1, 1, 1, 30);
    deformar(g, (p) => {
      const [l, h] = [(0.5 - p.y) * 5.2, (p.x + 0.5) * (alto - 0.12)];
      p.set(x + rumbo.x * l, h + rumbo.y * l, pz + rumbo.z * l);
    });
    grupo.add(malla(g, luzSuma('float l = 1. - vUv.y; k = .062 * smoothstep(1., .1, l) * smoothstep(0., .12, vUv.x) * smoothstep(1., .86, vUv.x) * smoothstep(-.02, .1, vP.y) * (.55 + .9 * nube(vec2(vP.z * 1.6 - uT * .1, vP.y * 2.2 + uT * .06)));'), [0, 0, 0], false));
  }
  const mancha = new THREE.PlaneGeometry(1, 1);
  deformar(mancha, (p) => {
    const l = ((0.5 - p.y) * alto) / -rumbo.y;
    p.set(px + p.x * ancho + rumbo.x * l, 0.012, pz + rumbo.z * l);
  });
  grupo.add(malla(mancha, luzSuma('vec2 q = abs(vUv - .5) * 2.; k = .5 * smoothstep(1., .8, q.x) * smoothstep(0., .22, vUv.y) * smoothstep(1., .97, vUv.y);'), [0, 0, 0], false));
  const mota = plano('#ffe9bd', {transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending});
  const polvo = Array.from({length: 70}, (_, i) => {
    const o = malla(new THREE.CircleGeometry(azar(`mr${i}`, 0.003, 0.0085), 8), mota, [0, 0, 0], false);
    grupo.add(o);
    return {o, x: azar(`mx${i}`, -0.5, 0.5), h: azar(`mh${i}`), l: azar(`ml${i}`, 0.2, 3.6), f: azar(`mf${i}`, 0, 6.3)};
  });

  // llama y su resplandor
  const llama = malla(deformar(esfera(0.014, 0.05, 0.014, 16), (p) => p.y > 0 && ((p.x *= 1 - 12 * p.y), (p.z *= 1 - 12 * p.y))), plano('#fff0c0'), [LAMPARA.x + 0.07, LAMPARA.y, LAMPARA.z], false);
  const halo = malla(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: {uK: {value: 1}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uK; varying vec2 vUv; void main() { float d = length(vUv - .5) * 2.; gl_FragColor = vec4(vec3(1., .52, .18) * uK * (.34 * pow(max(0., 1. - d), 2.6) + .5 * pow(max(0., 1. - d * 3.6), 2.)), 1.); }',
  }), [LAMPARA.x + 0.07, LAMPARA.y, LAMPARA.z + 0.02], false);
  grupo.add(llama, halo);

  return {
    grupo,
    aplicar: ({t, seg, llama: k, entra, camara}) => {
      const abre = entra ? suave(-0.1, 0.55, seg) : 1;
      hoja.rotation.y = -1.75 * abre;
      uHaz.value = 0.08 + 0.92 * abre;
      const tiembla = 1 + 0.07 * Math.sin(t * 13) + 0.05 * Math.sin(t * 29 + 1);
      llama.scale.set(0.8 + 0.4 * k, (0.7 + 0.6 * k) * tiembla, 0.8 + 0.4 * k);
      llama.visible = halo.visible = k > 0.01;
      halo.scale.setScalar((0.9 + 1.5 * k) * tiembla);
      halo.quaternion.copy(camara.quaternion);
      ((halo.material as THREE.ShaderMaterial).uniforms.uK as {value: number}).value = Math.min(1.3, k);
      for (const {o, x, h, l, f} of polvo) {
        const y = h * alto + rumbo.y * l + 0.05 * Math.sin(t * 0.5 + f);
        o.visible = y > 0.03 && abre > 0.3;
        o.position.set(px + x * ancho * 0.95 + rumbo.x * l + 0.04 * Math.sin(t * 0.7 + f * 2), y, pz + rumbo.z * l);
        o.quaternion.copy(camara.quaternion);
      }
    },
  };
};
/** Dónde alumbra la lámpara: justo encima de la mesa. */
export const LUZ_LAMPARA: [number, number, number] = [LAMPARA.x + 0.07, LAMPARA.y + 0.02, LAMPARA.z];

// --- puerto -----------------------------------------------------------------------------------------------------------

/** Muelle de sillares a la izquierda, barcas amarradas a la derecha y el pueblo al fondo. El agua la pone mar.ts. */
const crearMuelle = (luz: Luz): Decorado3D => {
  const m = silueta(luz);
  const grupo = new THREE.Group();
  const piezas: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 22; i++) for (let k = 0; k < 7; k++) {
    const [ancho, largo] = [1.1, 1.7];
    const z = 8 - i * largo + (k % 2) * 0.8;
    piezas.push(pintar(new THREE.BoxGeometry(ancho - 0.02, 0.5, largo - 0.02).translate(-ancho * (k + 0.5) - azar(`mb${i}${k}`, 0, 0.02), MUELLE - 0.25 - azar(`my${i}${k}`, 0, 0.015), z), () => tono(COLOR.piedra, COLOR.roca, azar(`mc${i}${k}`))));
    if (!k) for (const y of [0.2, -0.32]) piezas.push(pintar(new THREE.BoxGeometry(1.2, 0.5, largo - 0.03).translate(-0.62 + azar(`mv${i}${y}`, -0.03, 0.02), y, z + (y > 0 ? 0.7 : 0)), () => tono(COLOR.roca, COLOR.piedra, azar(`md${i}${y}`))));
  }
  // norays con su cabo
  for (const z of [-5.4, -10.4, -15.5]) {
    piezas.push(pintar(new THREE.CylinderGeometry(0.13, 0.17, 0.5, 18).translate(-0.42, MUELLE + 0.25, z), COLOR.maderaOscura), pintar(esfera(0.17, 0.07, 0.17, 16).translate(-0.42, MUELLE + 0.5, z), COLOR.maderaOscura));
    const cabo = crearTubo(m, () => 0.022, {color: () => COLOR.papiro, anillos: 40, lados: 6});
    cabo.poner([V(-0.42, MUELLE + 0.32, z), V(0.05, MUELLE + 0.05, z - 0.25), V(0.5, 0.45, z - 0.7), V(1.1, 0.75, z - 1.1)]);
    grupo.add(cabo.malla);
  }
  // el pueblo: casas bajas en la orilla del fondo
  for (let i = 0; i < 90; i++) {
    const [w, h, fila] = [azar(`cw${i}`, 2.4, 4.6), azar(`ch${i}`, 1.6, 2.7), i % 3];
    const casa = deformar(new THREE.BoxGeometry(w, h, 4, 2), (p) => p.y > 0 && Math.abs(p.x) < 0.01 && (p.y += w * 0.17)); // tejado a dos aguas
    piezas.push(pintar(casa.translate(-64 + i * 0.86 + azar(`cx${i}`, -0.6, 0.6), 0.6 + h / 2 + fila * 1.35 * (i < 66 ? 1 : 0.5), -88 - fila * 6), () => tono(COLOR.marmol, COLOR.muro, azar(`cc${i}`))));
  }
  grupo.add(unir(m, piezas), sierra(m, -170, 17, 3.1, COLOR.roca, -2));
  for (const [x, z, id] of [[-1.5, -5.6, 'a1'], [-1.95, -5.95, 'a2'], [-1.42, -6.35, 'a3']] as const) {
    const a = crearAnfora(m);
    a.position.set(x, MUELLE + 0.5, z);
    a.rotation.y = azar(id, 0, 3);
    a.scale.setScalar(1.35);
    grupo.add(a);
  }
  const barcas = [{x: 3.4, z: -9.5, r: 2.7}, {x: 1.9, z: -14.5, r: 3.3}, {x: 5.6, z: -17, r: 2.4}].map((b) => ({...b, figura: crearBarca(luz)}));
  barcas.forEach(({figura}) => grupo.add(figura.grupo));
  return {grupo, aplicar: ({t, fuerza}) => barcas.forEach(({x, z, r, figura}) => figura.aplicar({...flotar(x, z, r, t, fuerza, 5, 1.6, 0.08), t, fuerza, vela: false}))};
};

// --- caverna ----------------------------------------------------------------------------------------------------------

/** Dónde rebota la luz del fuego: delante de la pared. Alumbra el suelo y el borde de quien la mira. */
export const LUZ_PARED: [number, number, number] = [PARED.x, 1.2, PARED.z + 0.9];

const bulto = (x: number, y: number, s = 0) => 0.5 * Math.sin(x * 0.9 + 1.3 * Math.sin(y * 0.7 + s) + s) + 0.26 * Math.sin(x * 2.3 + y * 1.9 + s * 2) + 0.14 * Math.sin(x * 4.7 - y * 3.1 + s) + 0.07 * Math.sin(x * 9.1 + y * 7.7);

/** Pared del fondo encendida por el fuego, con la boca abierta al cielo a la derecha; delante, suelo, techo con estalactitas y un arco de roca. */
const crearCaverna = (luz: Luz): Decorado3D => {
  const m = silueta(luz, {interior: true});
  const borde = silueta(luz);
  const grupo = new THREE.Group();
  const uFuego = {value: 1};
  // la roca: el fuego la ilumina desde abajo a la izquierda y las sombras se restan de esa luz; por la boca entra el día
  const roca = (hueco: string) => new THREE.ShaderMaterial({
    uniforms: {...luz, uFuego}, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP, vN; void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${UNIFORMES}${RUIDO}
      uniform float uFuego, uDesfileK; uniform sampler2D uDesfile; varying vec3 vP, vN;
      float borde(vec2 p, vec2 centro, vec2 radio) { // < 1 dentro del hueco, con el filo roto de la roca
        vec2 b = (p - centro) / radio; float a = atan(b.y, b.x);
        return length(b) * (1. + .1 * sin(3. * a + 1.) + .06 * sin(7. * a) + .16 * (ruido(p * 3.1) - .5));
      }
      float alzado(vec2 q) { return .65 * nube(q * vec2(1.7, 2.4)) + .35 * nube(q * 6.3 + 7.); }
      void main() {
        vec3 m = normalize(vN); if (m.z < 0.) m = -m;
        vec2 q = vP.xy;
        float veta = nube(q * vec2(1.1, 2.3) + 4.), h = alzado(q);
        // relieve fino y grietas: la malla sola queda demasiado lisa
        m = normalize(m + 1.9 * vec3(h - alzado(q + vec2(.03, 0.)), h - alzado(q + vec2(0., .03)), 0.) / .03 * .16);
        float grieta = max(smoothstep(0., .02, abs(nube(q * vec2(.55, .8) + 11.) - .47)), smoothstep(.56, .5, ruido(q * .7 + 3.)));
        vec3 base = mix(vec3(.34, .27, .22), vec3(.64, .53, .43), veta) * (.55 + .8 * h) * (.5 + .5 * grieta);
        ${hueco}
      }`,
  });
  const hondo = new THREE.PlaneGeometry(26, 15, 260, 150);
  deformar(hondo, (p) => p.set(p.x, p.y + 4.5, PARED.z + 0.42 * bulto(p.x, p.y) * suave(0.3, 2.4, Math.hypot((p.x - PARED.x) / 1.5, p.y + 4.5 - PARED.y))  + 0.06 * bulto(p.x * 3, p.y * 3, 2)));
  const pared = malla(hondo, roca(`
    float r = borde(q, vec2(${n(BOCA.x)}, ${n(BOCA.y)}), vec2(${n(BOCA.ancho)}, ${n(BOCA.alto)}));
    if (r < 1.) discard;
    vec2 d = (q - vec2(${n(PARED.x)}, ${n(PARED.y - 0.15)})) / vec2(${n(PARED.ancho * 0.31)}, ${n(PARED.alto * 0.42)});
    float fuego = exp(-dot(d, d)) * uFuego;
    float relieve = .3 + 1.05 * max(dot(m, normalize(vec3(-.35, -.45, .8))), 0.);
    // las sombras tiemblan con la llama
    vec2 uv = (q - vec2(${n(PARED.x)}, ${n(PARED.y)})) / vec2(${n(PARED.ancho)}, ${n(PARED.alto)});
    uv *= 1. + .012 * sin(uT * 9.) + .008 * sin(uT * 23. + 1.);
    uv.x += .004 * sin(uT * 13. + q.y * 2.);
    uv += .5;
    float marco = step(0., uv.x) * smoothstep(1., .9, uv.x) * step(0., uv.y) * step(uv.y, 1.);
    float sombra = texture2D(uDesfile, uv).r * marco * uDesfileK;
    vec3 c = base * uAmbiente * .5;
    c += base * uLlama * 2.4 * fuego * relieve * (1. - .985 * sombra);
    c += base * uSolColor * (1.5 * exp(-(r - 1.) * 5.) + .28 * exp(-(r - 1.) * 1.3)) * (.35 + .8 * max(dot(m, normalize(vec3(${n(BOCA.x)} - q.x, ${n(BOCA.y)} - q.y, .7))), 0.));
    ${FINAL}`), [0, 0, 0], false);
  pared.frustumCulled = false;
  grupo.add(pared);

  // el arco por el que se ve la cueva desde lejos: casi negro, con el filo encendido
  const arco = malla(new THREE.PlaneGeometry(30, 26, 1, 1).translate(0, 4, 0), roca(`
    float r = borde(q, vec2(0., 1.75), vec2(1.25, 1.95));
    if (r < 1.) discard;
    vec3 c = base * uAmbiente * .16 + base * uLlama * .3 * exp(-(r - 1.) * 34.);
    ${FINAL}`), [0, 0, 8.2], false);
  arco.frustumCulled = false;
  grupo.add(arco);

  const piso = pisoDe.caverna;
  const suelo = new THREE.PlaneGeometry(22, 22, 220, 220).rotateX(-Math.PI / 2);
  deformar(suelo, (p) => {
    const libre = suave(0.5, 2.2, Math.hypot(p.x * 0.8, p.z + 2)); // donde se sientan y se anda, casi llano
    p.set(p.x, piso(p.x, p.z) - 0.02 + 0.045 * libre * bulto(p.x * 1.7, p.z * 1.7, 3), p.z);
  });
  pintar(suelo, ({x, z}) => tono(COLOR.roca, COLOR.muro, 0.4 + 0.35 * bulto(x * 1.3, z * 2.1)));
  grupo.add(malla(suelo, m));

  // piedras, y las rocas que separan la pared de la cuesta
  const pena = (x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number) =>
    pintar(deformar(esfera(rx, ry, rz, 30), (p) => p.multiplyScalar(1 + 0.15 * bulto(p.x * 2.2 + s, p.y * 2.2 + p.z, s) + 0.05 * bulto(p.x * 9 + s, p.y * 9 - p.z * 7, s))).translate(x, y, z), COLOR.roca);
  const sueltas = Array.from({length: 60}, (_, i) => {
    const [x, z] = [azar(`cvx${i}`, -4, 5.5), azar(`cvz${i}`, -5.4, 3)];
    if (Math.hypot(x, z + 1.8) < 1.7 || (Math.abs(x - 3.9) < 0.8)) return [];
    const r = azar(`cvr${i}`, 0.05, i % 6 || z > -1 ? 0.12 : 0.3);
    return [pena(x, piso(x, z) + r * 0.2, z, r, r * 0.6, r * 0.85, i)];
  }).flat();
  grupo.add(unir(borde, [...sueltas, pena(2.75, 0.3, -5.0, 0.5, 1.05, 0.5, 1), pena(3.05, 0.2, -4.1, 0.4, 0.6, 0.5, 2), pena(-3.3, 0.5, -3.8, 0.7, 1.7, 0.8, 3), pena(6.1, 1.6, -4.2, 0.7, 2, 1, 4)]));
  // techo: estalactitas en silueta, más largas en los lados
  const agujas: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 90; i++) {
    const [x, z] = [azar(`cax${i}`, -5, 6.5), azar(`caz${i}`, -5.3, 2.5)];
    if (Math.abs(x - BOCA.x) < 1.3 && z < -2) continue;
    const largo = azar(`cal${i}`) ** 2 * 1.5 + 0.35 + 0.28 * Math.min(3.5, Math.abs(x));
    const r = 0.07 + largo * 0.1;
    const cono = new THREE.ConeGeometry(r, largo, 14, 12, true).rotateX(Math.PI);
    agujas.push(pintar(deformar(cono, (p) => p.multiplyScalar(1 + 0.1 * Math.sin(p.y * 13 + i))).translate(x, 5.4 - largo / 2, z), COLOR.roca));
  }
  const techo = new THREE.PlaneGeometry(26, 20, 130, 100).rotateX(Math.PI / 2);
  deformar(techo, (p) => p.set(p.x, 5.35 + 0.35 * bulto(p.x, p.z, 1) + (p.x > 3 ? suave(3, 4.5, p.x) * 1.2 : 0), p.z));
  grupo.add(unir(borde, agujas), malla(pintar(techo, COLOR.roca), m));

  // haz del día que baja por la boca
  const haces = [0, 1, 2, 3, 4].map((i) => {
    const g = new THREE.PlaneGeometry(1, 1, 1, 20);
    deformar(g, (p) => {
      const l = (0.5 - p.y) * 6.5;
      p.set(BOCA.x + p.x * (1.7 + 0.35 * l) - 0.16 * l, BOCA.y + 0.9 - i * 0.42 - 0.33 * l, PARED.z + 0.3 + l * 0.94);
    });
    return malla(g, new THREE.ShaderMaterial({
      uniforms: luz, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vP; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${UNIFORMES}${RUIDO} varying vec3 vP; varying vec2 vUv; void main() { float l = 1. - vUv.y; float k = .045 * smoothstep(1., 0., l) * smoothstep(0., .3, vUv.x) * smoothstep(1., .7, vUv.x) * (.5 + .9 * nube(vec2(vP.x * 1.3 + uT * .07, vP.z * 1.2 - uT * .1))); gl_FragColor = vec4(uSolColor * k, 1.); }`,
    }), [0, 0, 0], false);
  });
  grupo.add(...haces, sierra(m, -150, 26, 2.2, COLOR.roca, -4), sierra(m, -80, 9, 5.3, COLOR.cipres, -4)); // el mundo de fuera, por la boca
  // pavesas del fuego que cruzan ante la pared
  const chispa = plano('#ffb765', {transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending});
  const pavesas = Array.from({length: 26}, (_, i) => {
    const o = malla(new THREE.CircleGeometry(azar(`pvr${i}`, 0.006, 0.015), 8), chispa, [0, 0, 0], false);
    grupo.add(o);
    return {o, x: azar(`pvx${i}`, -2.4, 2.4), z: azar(`pvz${i}`, -5.2, 0.5), v: azar(`pvv${i}`, 0.25, 0.6), f: azar(`pvf${i}`)};
  });
  return {
    grupo,
    aplicar: ({t, camara}) => {
      uFuego.value = tiembla(t);
      for (const {o, x, z, v, f} of pavesas) {
        const u = (t * v * 0.3 + f) % 1;
        o.position.set(x + 0.25 * Math.sin(t * 1.3 + f * 20) * u, 0.1 + u * 3.6, z);
        o.scale.setScalar(Math.sin(Math.PI * u) * (0.7 + 0.3 * Math.sin(t * 17 + f * 30)) + 0.001);
        o.quaternion.copy(camara.quaternion);
      }
    },
  };
};
/** Cómo tiembla la luz de un fuego. */
export const tiembla = (t: number) => 1 + 0.07 * Math.sin(t * 9) + 0.05 * Math.sin(t * 17 + 1) + 0.03 * Math.sin(t * 31);

export const decorados3D = {camino: crearCamino, portico: crearPortico, libreria: crearLibreria, puerto: crearMuelle, caverna: crearCaverna, plaza: crearPlaza};
