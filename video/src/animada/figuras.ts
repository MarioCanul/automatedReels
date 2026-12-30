// Las figuras de Entre Líneas: las personas, los barcos, la tinaja y las sombras de la caverna. Son siluetas a contraluz
// (material `silueta` de mar.ts), sin línea de tinta. Unidades: metros reales; la proa y la mirada, hacia +z.
import {random} from 'remotion';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {EnSilueta} from './guion.ts';
import {silueta, type Luz} from './contraluz.ts';
import {ola, PARED} from './mapa.ts';
import {crearTubo, deformar, esfera, malla, pintar, suave} from './piezas.ts';
import type {Flota, PoseMar} from './posesMar.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const azar = (s: string, min = 0, max = 1) => min + random(`fig-${s}`) * (max - min);
const mezcla = THREE.MathUtils.lerp;
const tono = (a: string, b: string, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k);

const COLOR = {capa: '#b3202a', capaSombra: '#6e0f1c', tunica: '#a4957a', piel: '#8c5a40', pelo: '#2a1d18', cana: '#6b5a4e', madera: '#6b4a33', maderaClara: '#a07a54', maderaOscura: '#33221a', lona: '#d8c8a6', cuerda: '#4b3a2b', barro: '#a65f3c'};

export type Figura = {grupo: THREE.Group; aplicar: (pose: PoseMar) => void};

const colocar = (o: THREE.Object3D, {base, giro}: Flota) => {
  o.position.set(...base);
  o.rotation.set(giro[0], giro[1], giro[2], 'YXZ');
};
/** Tubo fijo que pasa por los puntos dados: palos, cuerdas, bordas. */
const vara = (m: THREE.Material, r: number | ((u: number) => number), color: string, puntos: THREE.Vector3[], lados = 7) => {
  const t = crearTubo(m, typeof r === 'number' ? () => r : r, {color: () => color, anillos: Math.max(10, puntos.length * 6), lados});
  t.poner(puntos);
  return t.malla;
};

/** Recoloca una tela (rejilla) en cada fotograma: `f` da el punto de u (−1 a 1, a lo ancho) y v (0 arriba, 1 abajo). */
const tender = (g: THREE.BufferGeometry, f: (u: number, v: number, p: THREE.Vector3) => void) => {
  const [pos, uv, p] = [g.getAttribute('position'), g.getAttribute('uv'), new THREE.Vector3()];
  for (let i = 0; i < pos.count; i++) {
    f(uv.getX(i) * 2 - 1, 1 - uv.getY(i), p);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
};

// --- maderas ----------------------------------------------------------------------------------------------------------

/** Casco: una lámina doblada en dos bandas, con la quilla abajo; las puntas suben y se cierran. */
const crearCasco = (m: THREE.Material, {largo, manga, quilla, borda, proa, popa, cubierta}: {largo: number; manga: number; quilla: number; borda: number; proa: number; popa: number; cubierta: number}) => {
  const lleno = (s: number) => Math.max(0, 1 - Math.abs(s) ** 2.7) ** 0.72;
  const arrufo = (s: number) => (s > 0 ? proa * s ** 3 : popa * (-s) ** 3);
  const g = new THREE.PlaneGeometry(2, 2, 72, 36);
  // tablones: franjas a lo largo, con un verdugón claro cerca de la borda
  pintar(g, ({x, y}) => {
    const q = Math.abs(y);
    if (q > 0.93 || (q > 0.7 && q < 0.77)) return tono(COLOR.maderaClara, COLOR.madera, 0.2);
    return tono(COLOR.madera, COLOR.maderaOscura, 0.35 + 0.35 * (Math.floor(q * 12) % 2) + 0.2 * azar(`t${Math.floor(q * 12)}${Math.floor(x * 5)}`));
  });
  deformar(g, (p) => {
    const [s, q, lado] = [p.x, Math.abs(p.y), Math.sign(p.y)];
    const alto = borda + arrufo(s);
    const bajo = mezcla(-quilla, alto - 0.05, Math.abs(s) ** 5);
    p.set((lado * manga * 0.5 * lleno(s) * q ** 0.5), mezcla(bajo, alto, q ** 1.5), s * largo * 0.5 * (0.9 + 0.1 * q));
  });
  /** Medio ancho del interior a una altura: con él, ni el suelo ni los bancos asoman por fuera. */
  const dentro = (s: number, y: number) => {
    const alto = borda + arrufo(s);
    const bajo = mezcla(-quilla, alto - 0.05, Math.abs(s) ** 5);
    const q = Math.min(1, Math.max(0, (y - bajo) / (alto - bajo))) ** (1 / 1.5);
    return {x: manga * 0.48 * lleno(s) * q ** 0.5, y: Math.max(y, bajo), z: s * largo * 0.5 * (0.9 + 0.1 * q)};
  };
  const piso = pintar(new THREE.PlaneGeometry(2, 2, 6, 60), COLOR.madera);
  deformar(piso, (p) => {
    const {x, y, z} = dentro(p.y, cubierta);
    p.set(p.x * x, y, z);
  });
  const casco = new THREE.Group();
  casco.add(malla(g, m), malla(piso, m));
  return {casco, dentro};
};

/** Vela cuadrada colgada de su verga; `inflar` la mueve en cada fotograma. */
const crearVela = (m: THREE.Material, ancho: number, alto: number) => {
  const g = pintar(new THREE.PlaneGeometry(2, 1, 32, 24), ({x}) => tono(COLOR.lona, COLOR.maderaClara, 0.16 * (Math.abs(Math.round(x * 3.5)) % 2)));
  const o = malla(g, m);
  o.frustumCulled = false;
  const inflar = (t: number, panza: number, flameo: number) =>
    tender(g, (u, v, p) => {
      const hueco = (1 - u * u * 0.8) * Math.sin(Math.PI * Math.min(1, 0.12 + 0.75 * v));
      p.set(u * ancho * 0.5 * (1 - 0.08 * v), -alto * v + 0.1 * alto * v * u * u, panza * hueco + flameo * v * Math.sin(v * 5 + u * 3 - t * 8));
    });
  return {malla: o, inflar};
};

/** Tabla de puntas astilladas, a lo largo de z. */
const crearTabla = (m: THREE.Material, largo: number, ancho: number, semilla: string) => {
  const g = new THREE.BoxGeometry(ancho, 0.07, largo, 9, 1, 24);
  pintar(g, ({x, z}) => tono(COLOR.maderaClara, COLOR.madera, 0.25 + 0.45 * azar(`${semilla}${Math.round((x / ancho) * 5)}`) + 0.15 * Math.sin(z * 9 + x * 20)));
  deformar(g, (p) => {
    const punta = Math.abs(p.z) / (largo / 2);
    if (punta > 0.95) p.z += Math.sign(p.z) * azar(`${semilla}p${Math.round((p.x / ancho) * 9)}${Math.sign(p.z)}`, -0.2, 0.16) * Math.min(1, largo / 2);
  });
  return malla(g, m);
};

const crearBarco = (luz: Luz): Figura => {
  const m = silueta(luz);
  const grupo = new THREE.Group();
  grupo.add(crearCasco(m, {largo: 14, manga: 4.6, quilla: 1.3, borda: 1.25, proa: 1.5, popa: 2.1, cubierta: 0.75}).casco);
  // codaste que se curva hacia dentro, roda, y los dos remos de timón
  grupo.add(vara(m, (u) => 0.2 - 0.13 * u, COLOR.madera, [V(0, 2.4, -6.5), V(0, 3.9, -7.15), V(0, 5.1, -6.9), V(0, 5.6, -6.1), V(0, 5.3, -5.5)]));
  grupo.add(vara(m, (u) => 0.2 - 0.1 * u, COLOR.madera, [V(0, 1.6, 6.4), V(0, 2.9, 7.1), V(0, 3.7, 7.35)]));
  for (const x of [-1, 1]) grupo.add(vara(m, (u) => 0.07 + 0.16 * suave(0.68, 0.78, u), COLOR.maderaOscura, [V(x * 1.3, 3.6, -4.4), V(x * 1.75, 1.2, -5.5), V(x * 2.05, -0.9, -6.4)]));
  // caseta de popa
  const caseta = pintar(new THREE.BoxGeometry(2.1, 1.15, 2, 2, 2, 2), COLOR.madera);
  deformar(caseta, (p) => p.y > 0.5 && (p.y -= 0.16 * Math.abs(p.x)));
  grupo.add(malla(caseta, m, [0, 1.75, -4]));
  // palo, verga cruzada y vela rasgada
  const tope = V(0.25, 10.2, 0.35);
  grupo.add(vara(m, (u) => 0.19 - 0.09 * u, COLOR.maderaOscura, [V(0, 0.4, 0.4), V(0.08, 5, 0.42), tope]));
  const aparejo = new THREE.Group();
  aparejo.position.set(0.2, 8.6, 0.55);
  aparejo.rotation.set(0, -0.85, 0.2);
  aparejo.add(vara(m, (u) => 0.13 - 0.1 * Math.abs(u - 0.5), COLOR.maderaOscura, [V(-4.1, -0.12, 0), V(0, 0.08, 0), V(4.1, -0.12, 0)]));
  const vela = crearVela(silueta(luz, {rota: 0.85, tela: 0.35}), 7.6, 5.4);
  const entera = crearVela(silueta(luz, {tela: 0.5}), 7.6, 5.2);
  aparejo.add(vela.malla, entera.malla);
  grupo.add(aparejo);
  // carga: ánforas de pie en cubierta, apoyadas unas en otras
  const carga = new THREE.Group();
  for (let i = 0; i < 15; i++) {
    const a = crearAnfora(m);
    a.scale.setScalar(1.45);
    a.position.set(-1.62 + (i % 3) * 0.5 + 0.12 * (Math.floor(i / 3) % 2), 1.28, -0.75 + Math.floor(i / 3) * 0.5);
    a.rotation.set(azar(`ca${i}`, -0.06, 0.06), azar(`cb${i}`, 0, 3), azar(`cc${i}`, -0.07, 0.07));
    carga.add(a);
  }
  grupo.add(carga);
  // jarcia: a proa, a popa y a las bordas; dos cabos sueltos que azota el viento
  const jarcia = [V(0, 3.5, 7.1), V(0, 4.6, -6.9), V(-2.1, 1.3, -0.6), V(2.1, 1.3, -0.6), V(-2.1, 1.3, 1.5), V(2.1, 1.3, 1.5)].map((p) => vara(m, 0.03, COLOR.cuerda, [tope, tope.clone().lerp(p, 0.5).add(V(0, -0.18, 0)), p], 5));
  grupo.add(...jarcia);
  const cabos = [-3.6, 3.7].map(() => crearTubo(m, (u) => 0.035 - 0.015 * u, {color: () => COLOR.cuerda, anillos: 24, lados: 5}));
  cabos.forEach((c) => aparejo.add(c.malla));
  return {
    grupo,
    aplicar: (pose) => {
      colocar(grupo, pose);
      vela.malla.visible = !pose.vela;
      entera.malla.visible = carga.visible = pose.vela;
      jarcia[2].visible = !pose.vela; // cruzaría por delante de Zenón
      cabos.forEach((c) => (c.malla.visible = !pose.vela));
      aparejo.rotation.z = pose.vela ? 0.03 : 0.2;
      if (pose.vela) entera.inflar(pose.t, 1.5, 0.05);
      else vela.inflar(pose.t, 1.5, 0.22);
      cabos.forEach((c, i) => c.poner(Array.from({length: 7}, (_, k) => V((i ? 3.7 : -3.6) + 0.5 * k * 0.6, -k * 0.62, 0.25 * k * Math.sin(pose.t * 6 - k * 0.8 + i)))));
    },
  };
};

export const crearBarca = (luz: Luz): Figura => {
  const m = silueta(luz);
  const grupo = new THREE.Group();
  const {casco, dentro} = crearCasco(m, {largo: 5, manga: 1.6, quilla: 0.34, borda: 0.42, proa: 0.55, popa: 0.4, cubierta: 0.02});
  grupo.add(casco);
  grupo.add(vara(m, (u) => 0.06 - 0.03 * u, COLOR.madera, [V(0, 0.75, 2.25), V(0, 1.15, 2.55), V(0, 1.45, 2.5)]));
  for (const s of [-0.62, 0.05, 0.5]) {
    const {x, y, z} = dentro(s, 0.3);
    grupo.add(malla(pintar(new THREE.BoxGeometry(1.86 * x, 0.05, 0.22), COLOR.maderaClara), m, [0, y, z]));
  }
  grupo.add(vara(m, (u) => 0.055 - 0.025 * u, COLOR.maderaOscura, [V(0, 0, 0.75), V(0, 1.9, 0.75), V(0, 3.9, 0.75)]));
  grupo.add(vara(m, (u) => 0.03 + 0.07 * suave(0.7, 0.8, u), COLOR.madera, [V(0.5, 0.95, -1.75), V(0.75, 0.3, -2.2), V(0.95, -0.35, -2.6)]));
  const aparejo = new THREE.Group();
  aparejo.position.set(0, 3.55, 0.82);
  aparejo.rotation.set(0, 0.35, 0.04);
  aparejo.add(vara(m, (u) => 0.045 - 0.03 * Math.abs(u - 0.5), COLOR.maderaOscura, [V(-1.55, 0, 0), V(0, 0.03, 0), V(1.55, 0, 0)]));
  const vela = crearVela(silueta(luz, {tela: 0.9}), 2.9, 2.7);
  // aferrada: la lona recogida en bolsas bajo la verga
  const recogida = vara(m, (u) => 0.085 + 0.025 * Math.sin(u * 40), COLOR.lona, [V(-1.4, -0.09, 0.02), V(0, -0.1, 0.03), V(1.4, -0.09, 0.02)], 9);
  aparejo.add(vela.malla, recogida);
  grupo.add(aparejo);
  // con la vela puesta los obenques bajan a las bordas; recogida, van a proa y no cruzan por delante de Zenón
  const cuerdas = (puntas: THREE.Vector3[]) => {
    const g = new THREE.Group();
    g.add(...puntas.map((p) => vara(m, 0.007, COLOR.cuerda, [V(0, 3.85, 0.75), V(0, 3.85, 0.75).lerp(p, 0.5), p], 5)));
    grupo.add(g);
    return g;
  };
  const [aBordas, aProa] = [cuerdas([V(-0.72, 0.42, 0.2), V(0.72, 0.42, 0.2)]), cuerdas([V(0, 1.2, 2.5), V(-0.42, 0.56, 1.75), V(0.42, 0.56, 1.75)])];
  return {
    grupo,
    aplicar: (pose) => {
      colocar(grupo, pose);
      vela.malla.visible = aBordas.visible = pose.vela;
      recogida.visible = aProa.visible = !pose.vela;
      if (pose.vela) vela.inflar(pose.t, 0.62, 0.03);
    },
  };
};

/** Ánfora de pie; mide 0,75 m, con el centro en su origen. */
export const crearAnfora = (m: THREE.Material) => {
  const perfil = [[0.02, -0.36], [0.05, -0.33], [0.12, -0.12], [0.16, 0.06], [0.13, 0.2], [0.06, 0.27], [0.055, 0.36], [0.075, 0.38]].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.Group();
  g.add(malla(pintar(new THREE.LatheGeometry(perfil, 28), COLOR.barro), m));
  for (const x of [-1, 1]) g.add(vara(m, 0.014, COLOR.barro, [V(x * 0.06, 0.34, 0), V(x * 0.15, 0.3, 0), V(x * 0.12, 0.17, 0)]));
  return g;
};

const crearRestos = (luz: Luz): Figura => {
  const m = silueta(luz);
  const tela = silueta(luz, {rota: 0.7});
  const grupo = new THREE.Group();
  const conJiron = new THREE.Group();
  conJiron.add(crearTabla(m, 2.3, 0.4, 'a'));
  // un jirón de la capa, enganchado: medio en la tabla y medio en el agua
  const jiron = deformar(pintar(new THREE.PlaneGeometry(1, 1, 22, 22), ({x, y}) => tono(COLOR.capa, COLOR.capaSombra, 0.5 + 0.5 * Math.sin(x * 14 + y * 5))), (p) => {
    const [x, z] = [p.x * 0.95, p.y * 0.62];
    p.set(x + 0.1, 0.065 - 0.06 * suave(0.16, 0.3, Math.abs(x + 0.1)) + 0.022 * Math.sin(p.x * 14 + p.y * 5), z + 0.25 + 0.12 * Math.sin(p.x * 5));
  });
  conJiron.add(malla(jiron, tela));
  const velamen = new THREE.Group();
  const lona = pintar(new THREE.PlaneGeometry(1, 1, 40, 40), ({x, y}) => tono(COLOR.lona, COLOR.maderaClara, 0.18 + 0.16 * Math.sin(x * 21 + 3 * Math.sin(y * 6))));
  const pano = malla(lona, tela);
  pano.frustumCulled = false;
  velamen.add(pano, vara(m, (u) => 0.055 - 0.05 * Math.abs(u - 0.5), COLOR.madera, [V(0.98, 0.03, -1.75), V(1, 0.05, 0), V(0.97, 0.03, 1.75)]));
  const anfora = new THREE.Group();
  const cuerpo = crearAnfora(m);
  cuerpo.rotation.x = Math.PI / 2 - 0.18;
  anfora.add(cuerpo);
  const piezas = [conJiron, crearTabla(m, 1.7, 0.36, 'b'), crearTabla(m, 1.5, 0.3, 'c'), velamen, anfora];
  // cada pieza lleva su sombra en el agua: la misma forma aplastada y un poco corrida. Sin ella parecen recortes pegados
  const [oscuro, oscuroRoto] = [silueta(luz, {sombra: true}), silueta(luz, {sombra: true, rota: 0.7})];
  const sombras = piezas.map((o) => {
    const s = o.clone();
    s.traverse((h) => h instanceof THREE.Mesh && (h.material = h.material === tela ? oscuroRoto : oscuro));
    s.scale.y = 0.04;
    return s;
  });
  grupo.add(...piezas, ...sombras);
  return {
    grupo,
    aplicar: ({piezas: poses, t}) => {
      piezas.forEach((o, i) => {
        colocar(o, poses![i]);
        colocar(sombras[i], poses![i]);
        sombras[i].position.add(V(0.07, 0.012, 0.1));
      });
      // la lona respira con el agua: se hunde y asoma por zonas
      tender(lona, (u, v, p) => {
        const [x, y] = [u / 2, 0.5 - v];
        p.set(-x * 1.9 + 0.02, 0.09 + 0.045 * Math.sin(x * 7 + t * 1.1) * Math.cos(y * 6 - t * 0.8) + 0.02 * Math.sin(y * 19 + x * 4), y * 3.1);
      });
    },
  };
};

// --- Zenón --------------------------------------------------------------------------------------------------------------

/** Rizos: bolas repartidas por el cráneo donde `donde` lo permite, unidas en una sola malla. */
const crearRizos = (m: THREE.Material, cuantos: number, r: [number, number], color: (i: number) => THREE.Color, donde: (d: THREE.Vector3) => THREE.Vector3 | null, semilla: string) => {
  const bolas: THREE.BufferGeometry[] = [];
  for (let i = 0; bolas.length < cuantos && i < cuantos * 12; i++) {
    const [y, a] = [azar(`${semilla}y${i}`, -1, 1), azar(`${semilla}a${i}`, 0, Math.PI * 2)];
    const p = donde(V(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)));
    if (!p) continue;
    const k = azar(`${semilla}r${i}`, ...r);
    bolas.push(pintar(esfera(k, k * azar(`${semilla}e${i}`, 0.8, 1.3), k, 9).translate(p.x, p.y, p.z), () => color(i)));
  }
  return malla(mergeGeometries(bolas), m);
};

const crearSombraLarga = (luz: Luz) => malla(pintar(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), '#000000'), silueta(luz, {sombra: 'larga'}), [0, 0, 0], false);
/** Extiende la sombra larga desde los pies en dirección contraria al sol; `giro`: el de quien la lleva. */
const tenderSombra = (o: THREE.Object3D, sol: THREE.Vector3, giro: number, ancho: number, largo: number) => {
  o.rotation.y = Math.atan2(-sol.x, -sol.z) - giro;
  o.position.y = 0.013;
  o.scale.set(ancho, 1, largo);
};

type Rasgos = {capa?: boolean; barba?: boolean; canas?: number; diadema?: boolean; colorTunica?: string; semilla?: string};
/** Una persona. Sin opciones, Zenón: túnica clara, barba y capa roja. */
const crearPersona = (comun: Luz, {capa: conCapa = true, barba = true, canas = barba ? 0.8 : 0.2, diadema = false, colorTunica = COLOR.tunica, semilla = ''}: Rasgos = {}): Figura => {
  const luz: Luz = {...comun, uSombra: {value: 0}}; // a cada persona se le puede tapar el sol por separado
  const m = silueta(luz);
  const tela = silueta(luz, {tela: 0.8});
  const grupo = new THREE.Group();
  const cuerpo = new THREE.Group();
  const torso = new THREE.Group(); // origen: la pelvis
  cuerpo.add(torso);
  grupo.add(cuerpo);

  // túnica: medio ancho, altura y medio fondo de cada anillo, del bajo a los hombros
  const perfil = new THREE.CatmullRomCurve3([V(0.245, -0.4, 0.19), V(0.215, -0.2, 0.17), V(0.18, -0.02, 0.145), V(0.152, 0.13, 0.112), V(0.178, 0.27, 0.13), V(0.2, 0.39, 0.128), V(0.196, 0.46, 0.105), V(0.11, 0.515, 0.08), V(0.055, 0.54, 0.055)]);
  const tunica = new THREE.CylinderGeometry(1, 1, 1, 72, 48, true);
  deformar(tunica, (p) => {
    const e = perfil.getPoint(Math.min(1, Math.max(0, p.y + 0.5)));
    const a = Math.atan2(p.z, p.x);
    const pliegue = 1 + 0.085 * suave(0.12, -0.35, e.y) * Math.cos(a * 11 + 1.5 * Math.sin(a * 2)) + 0.022 * suave(0.1, 0.25, e.y) * suave(0.5, 0.35, e.y) * Math.cos(a * 8);
    p.set(p.x * e.x * pliegue, e.y + 0.012 * suave(0, -0.4, e.y) * Math.cos(a * 11), p.z * e.z * pliegue);
  });
  pintar(tunica, ({x, y, z}) => tono(colorTunica, COLOR.maderaOscura, 0.12 + 0.2 * (0.5 + 0.5 * Math.cos(Math.atan2(z, x) * 11)) * suave(0.12, -0.3, y)));
  // el faldón va aparte para esconderlo al sentarse; el corte queda bajo el cinturón
  const faldon = tunica.clone();
  const [arriba, abajo]: number[][] = [[], []];
  const [caras, alturas] = [tunica.getIndex()!, tunica.getAttribute('position')];
  for (let i = 0; i < caras.count; i += 3) {
    const t = [0, 1, 2].map((k) => caras.getX(i + k));
    (Math.max(...t.map((k) => alturas.getY(k))) > 0.125 ? arriba : abajo).push(...t);
  }
  tunica.setIndex(arriba);
  faldon.setIndex(abajo);
  const falda = malla(faldon, m);
  const reposo = faldon.getAttribute('position').clone();
  torso.add(malla(tunica, m), falda);
  torso.add(malla(pintar(new THREE.CylinderGeometry(1, 1, 0.045, 40, 1, true).scale(0.159, 1, 0.119), COLOR.maderaOscura), m, [0, 0.13, 0]));
  torso.add(vara(m, (u) => 0.062 - 0.012 * u, COLOR.piel, [V(0, 0.47, -0.01), V(0, 0.55, 0), V(0, 0.64, 0.012)], 12));
  // la capa rodea el cuello y se cierra en el hombro derecho
  const vuelta = crearTubo(tela, (u) => 0.033 + 0.007 * Math.sin(u * 21), {color: (u) => (Math.sin(u * 26) > 0.2 ? COLOR.capa : COLOR.capaSombra), anillos: 60, achatado: 0.75});
  vuelta.poner([V(0.05, 0.512, -0.093), V(-0.11, 0.5, -0.085), V(-0.165, 0.485, -0.01), V(-0.1, 0.485, 0.085), V(0.03, 0.45, 0.12), V(0.12, 0.475, 0.08), V(0.165, 0.485, -0.01), V(0.11, 0.5, -0.085), V(-0.03, 0.516, -0.09)]);
  if (conCapa) torso.add(vuelta.malla);

  const cabeza = new THREE.Group();
  cabeza.position.set(0, 0.6, 0.012);
  torso.add(cabeza);
  const piel = (g: THREE.BufferGeometry, pos: [number, number, number]) => malla(pintar(g, COLOR.piel), m, pos);
  cabeza.add(piel(esfera(0.079, 0.108, 0.093), [0, 0.11, 0]), piel(esfera(0.06, 0.058, 0.066), [0, 0.045, 0.022]));
  const nariz = piel(deformar(esfera(0.0135, 0.036, 0.026, 16), (p) => (p.z -= 0.22 * p.y)), [0, 0.093, 0.085]);
  cabeza.add(nariz, piel(esfera(0.05, 0.014, 0.02, 16), [0, 0.128, 0.08]));
  for (const x of [-1, 1]) cabeza.add(piel(esfera(0.012, 0.028, 0.018, 12), [x * 0.082, 0.095, -0.005]));
  const pelo = (i: number) => tono(COLOR.pelo, COLOR.cana, azar(`${semilla}cana${i}`) ** (canas > 1 ? 0.6 : 3) * canas);
  // debajo de los rizos, pelo y barba macizos: que no se vean bolas sueltas
  const mata = (g: THREE.BufferGeometry, pos: [number, number, number]) => malla(pintar(g, canas > 1 ? '#4f463f' : COLOR.pelo), m, pos);
  cabeza.add(mata(esfera(0.085, 0.1, 0.088), [0, 0.128, -0.017]), ...(barba ? [mata(esfera(0.061, 0.052, 0.06), [0, 0.018, 0.034])] : []));
  cabeza.add(crearRizos(m, 300, [0.011, 0.019], pelo, (d) => (d.z > 0.34 && d.y < 0.6) || d.y < -0.5 ? null : V(d.x * 0.086, 0.12 + d.y * 0.108, -0.01 + d.z * 0.096), `${semilla}pelo`));
  if (barba) cabeza.add(crearRizos(m, 170, [0.009, 0.014], pelo, (d) => d.y > 0.12 - 0.75 * (1 - Math.abs(d.x)) * suave(0.3, 0.7, d.z) + 0.25 * Math.abs(d.x) || d.z < -0.1 ? null : V(d.x * 0.068, 0.04 + d.y * 0.07, 0.022 + d.z * 0.072), 'barba'));
  if (diadema) cabeza.add(malla(pintar(new THREE.TorusGeometry(0.097, 0.009, 10, 48).rotateX(Math.PI / 2 - 0.16), '#e0b65a'), m, [0, 0.158, -0.004]));
  const rasgos = new THREE.Group();
  for (const x of [-1, 1]) {
    rasgos.add(malla(pintar(esfera(0.0125, 0.0075, 0.006, 14), '#efe4d2'), m, [x * 0.031, 0.108, 0.088]));
    rasgos.add(malla(pintar(esfera(0.0062, 0.0068, 0.004, 12), '#0d0907'), m, [x * 0.031, 0.108, 0.0935]));
    rasgos.add(vara(m, (u) => 0.0055 - 0.002 * u, COLOR.pelo, [V(x * 0.013, 0.127, 0.1), V(x * 0.032, 0.133, 0.096), V(x * 0.052, 0.125, 0.08)], 6));
  }
  cabeza.add(rasgos);

  // brazos y piernas: dos huesos de largo fijo; el codo o la rodilla sale hacia `dobla`
  const colorBrazo = (u: number) => (u < 0.2 ? colorTunica : COLOR.piel);
  const brazos = [-1, 1].map(() => crearTubo(m, (u) => mezcla(0.056, 0.03, suave(0, 0.85, u)), {color: colorBrazo, anillos: 34}));
  const piernas = [-1, 1].map(() => crearTubo(m, (u) => mezcla(0.082, 0.04, suave(0, 0.95, u)) + 0.012 * Math.sin(Math.PI * suave(0.5, 0.9, u)), {color: () => COLOR.piel, anillos: 30}));
  const manos = [-1, 1].map(() => piel(esfera(0.036, 0.021, 0.068, 16), [0, 0, 0]));
  // sentado: la túnica cubre los muslos hasta la rodilla y cuelga entre ellos
  const muslos = [-1, 1].map(() => crearTubo(m, (u) => mezcla(0.112, 0.084, u), {color: (u) => tono(colorTunica, COLOR.maderaOscura, 0.14 + 0.1 * Math.sin(u * 9)), anillos: 22, lados: 16, achatado: 0.86}));
  const regazo = malla(pintar(esfera(0.15, 0.075, 0.17, 20), colorTunica), m);
  cuerpo.add(...muslos.map((o) => o.malla), regazo);
  // papiro: la hoja que cuelga entre las manos y un rollo en cada una
  const hoja = pintar(new THREE.PlaneGeometry(2, 1, 20, 14), ({x, y}) => (Math.abs(x) < 0.86 && Math.abs(y) < 0.4 && Math.sin(y * 62) > 0.55 && Math.abs(Math.sin(x * 5)) > 0.12 ? new THREE.Color('#7d6540') : new THREE.Color('#e2cd9d')));
  const papiro = new THREE.Group();
  const pliego = malla(hoja, silueta(luz, {tela: 0.6}));
  pliego.frustumCulled = false;
  const rollos = [-1, 1].map(() => malla(pintar(new THREE.CylinderGeometry(0.026, 0.026, 0.3, 16), '#cbb27c'), m));
  papiro.add(pliego, ...rollos);
  cuerpo.add(papiro);
  const sombra = malla(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), silueta(luz, {sombra: 'difusa'}), [0, 0, 0], false);
  pintar(sombra.geometry, '#000000');
  const larga = crearSombraLarga(luz);
  cuerpo.add(sombra, larga);
  const pies = [-1, 1].map(() => piel(esfera(0.045, 0.034, 0.125, 18), [0, 0, 0]));
  cuerpo.add(...brazos.map((b) => b.malla), ...piernas.map((p) => p.malla), ...manos, ...pies);
  const doblar = (a: THREE.Vector3, b: THREE.Vector3, hueso: number, dobla: THREE.Vector3) => {
    const eje = b.clone().sub(a);
    const largo = Math.min(eje.length(), hueso * 1.99);
    eje.normalize();
    const fin = a.clone().addScaledVector(eje, largo);
    const fuera = dobla.clone().addScaledVector(eje, -dobla.dot(eje)).normalize();
    const codo = a.clone().addScaledVector(eje, largo / 2).addScaledVector(fuera, Math.sqrt(hueso ** 2 - (largo / 2) ** 2));
    return [a, a.clone().lerp(codo, 0.55), codo, codo.clone().lerp(fin, 0.5), fin];
  };

  // capa: una rejilla (u de hombro a hombro, v hacia abajo) que cae, vuela o flota
  const capa = pintar(new THREE.PlaneGeometry(2, 1, 34, 36), ({x, y}) => tono(COLOR.capa, COLOR.capaSombra, 0.38 + 0.38 * Math.sin(x * 9 + 2 * y) + 0.15 * (0.5 - y)));
  const manto = malla(capa, tela);
  manto.frustumCulled = false;
  if (conCapa) cuerpo.add(manto);

  const tabla = crearTabla(m, 1.9, 0.36, 'z');
  const soporte = new THREE.Group(); // la tabla cruza delante de él: su largo va de lado a lado
  tabla.rotation.y = Math.PI / 2;
  soporte.add(tabla);
  grupo.add(soporte);

  const LARGO = 1.2;
  const espalda = perfil.getPoints(40); // medio ancho y medio fondo del torso a cada altura
  const alTorso = new THREE.Matrix4();
  return {
    grupo,
    aplicar: (pose) => {
      const c = pose.cuerpo!;
      luz.uSombra.value = pose.enSombra ?? 0;
      colocar(cuerpo, pose);
      soporte.visible = Boolean(pose.tabla);
      if (pose.tabla) colocar(soporte, pose.tabla);
      torso.position.set(...c.pelvis);
      torso.rotation.set(c.torso[0], c.torso[1], c.torso[2], 'YXZ');
      torso.updateMatrix();
      alTorso.copy(torso.matrix).invert();
      cabeza.rotation.set(c.cabeza[0], c.cabeza[1], c.cabeza[2], 'YXZ');
      rasgos.visible = c.rasgos;
      falda.visible = !c.sentado;
      regazo.visible = Boolean(c.sentado);
      regazo.position.set(c.pelvis[0], c.pelvis[1] - 0.01, c.pelvis[2] + 0.16);
      papiro.visible = c.papiro !== undefined;
      if (c.papiro !== undefined) {
        const [a, b] = c.manos;
        const [mx, my, mz] = [0, 1, 2].map((i) => (a[i] + b[i]) / 2);
        const medio = Math.abs(b[0] - a[0]) / 2;
        tender(hoja, (u, v, p) => p.set(mx + u * medio, my + 0.15 - 0.3 * v + 0.004 * Math.sin(v * 9), mz + 0.035 - 0.05 * (1 - u * u) + 0.03 * (v - 0.5)));
        rollos.forEach((o, i) => o.position.set(c.manos[i][0], c.manos[i][1], c.manos[i][2] + 0.035));
      }
      // sombra hacia la cámara, más larga cuanto más bajo está el sol. Solo en tierra
      const sol = luz.uSol.value as THREE.Vector3;
      const alcance = Math.min(1.3, 0.38 / Math.max(sol.y, 0.1));
      sombra.visible = pose.fuerza === 0 && !c.sentado && !pose.larga;
      larga.visible = Boolean(pose.larga);
      if (larga.visible) tenderSombra(larga, sol, pose.giro[1], c.sentado ? 0.75 : 0.62, c.sentado ? 3 : 6);
      sombra.rotation.y = Math.atan2(-sol.x, -sol.z) - pose.giro[1];
      sombra.position.set(0, 0.014, alcance * 0.45).applyAxisAngle(V(0, 1, 0), sombra.rotation.y);
      sombra.scale.set(0.3, 1, alcance);
      const enTorso = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(torso.matrix);
      const rodillas: number[] = []; // cuánto se adelanta cada una desde el eje del torso
      [-1, 1].forEach((x, i) => {
        const brazo = doblar(enTorso(x * 0.178, 0.445, 0), V(...c.manos[i]), 0.29, i === 1 && c.codo ? V(...c.codo) : c.sentado ? V(x * 0.35, -1, -0.15) : V(x * 0.7, c.mojada ? 0.35 : -0.25, -0.6));
        brazos[i].poner(brazo);
        const palma = brazo[4].clone().sub(brazo[3]).normalize();
        if (c.mojada) palma.y *= 0.15; // apoyada en la tabla
        manos[i].quaternion.setFromUnitVectors(V(0, 0, 1), palma.normalize());
        manos[i].position.copy(brazo[4]).addScaledVector(palma, 0.035);
        const pierna = doblar(enTorso(x * 0.085, -0.04, 0), V(...c.pies[i]).add(V(0, 0.04, 0)), 0.44, V(x * 0.15, 0, 1));
        piernas[i].poner(pierna);
        rodillas.push(pierna[2].clone().applyMatrix4(alTorso).z);
        muslos[i].malla.visible = Boolean(c.sentado);
        if (c.sentado) muslos[i].poner([pierna[0], pierna[1], pierna[2].clone().lerp(pierna[1], 0.12)]);
        pies[i].position.copy(pierna[4]).add(V(0, -0.025, 0.055));
      });

      // el faldón se abre con la zancada: la rodilla lo empuja en vez de atravesarlo
      const abrir = (z: number) => Math.max(0, (z + 0.09) / 0.19 - 1);
      const [delante, detras] = [abrir(Math.max(...rodillas)), abrir(-Math.min(...rodillas))];
      const vuelo = faldon.getAttribute('position');
      for (let i = 0; i < reposo.count; i++) vuelo.setZ(i, reposo.getZ(i) * (1 + (reposo.getZ(i) > 0 ? delante : detras) * suave(0.1, -0.36, reposo.getY(i))));
      vuelo.needsUpdate = true;

      const [seno, coseno] = [Math.sin(pose.giro[1]), Math.cos(pose.giro[1])];
      // el viento sopla siempre igual en el mundo: hacia la derecha del cuadro y un poco a cámara
      const viento = V(0.94 * coseno - 0.34 * seno, 0, 0.94 * seno + 0.34 * coseno);
      const {t} = pose;
      cuerpo.updateMatrix();
      const alCuerpo = cuerpo.matrix.clone().invert();
      tender(capa, (u, v, p) => {
        p.copy(enTorso(u * 0.185, 0.485 - 0.02 * u * u, -0.075 - 0.03 * (1 - u * u)));
        if (c.mojada) {
          // sale del agua pegada a la espalda y el resto flota tras él, siguiendo la ola
          const seco = p.y;
          p.set(p.x + u * 0.34 * v + 0.05 * Math.sin(v * 5 + t * 1.6), 0, p.z - LARGO * 0.85 * v).applyMatrix4(cuerpo.matrix);
          p.y = ola(p.x, p.z, t, pose.fuerza) + 0.02 + 0.035 * Math.sin(u * 5 + v * 7 - t * 2.4); // unas ondas asoman y otras se hunden
          p.applyMatrix4(alCuerpo);
          p.y = mezcla(seco, p.y, suave(0.02, 0.34, v));
        } else {
          const alza = c.viento * (0.55 + 0.75 * v) * 1.15;
          const onda = v * (0.045 + 0.1 * c.viento) * Math.sin(v * 6.5 - t * 6.2 + u * 1.7) + 0.03 * v * Math.sin(u * 8 + t * 1.3);
          p.y -= LARGO * v * Math.cos(alza) * (1 - 0.05 * u * u);
          p.addScaledVector(viento, LARGO * v * Math.sin(alza));
          p.x += u * 0.13 * v;
          p.z += -0.05 * suave(0, 0.3, v) - onda;
          p.y += 0.35 * onda;
          // la tela cae por fuera de la espalda, nunca a través
          p.applyMatrix4(alTorso);
          const e = espalda.find((q) => q.y >= p.y);
          if (e && (!c.sentado || p.y > 0)) p.z = Math.min(p.z, -(e.z * (1.09 + detras * suave(0.1, -0.36, p.y)) + 0.022) * Math.sqrt(Math.max(0, 1 - (p.x / (e.x + 0.03)) ** 2)));
          p.applyMatrix4(torso.matrix);
          // sentado: lo que llegaría por debajo del asiento se extiende detrás
          if (c.sentado && p.y < 0.03) {
            p.z -= 0.55 * (0.03 - p.y);
            p.y = 0.03 + 0.012 * Math.sin(u * 7 + v * 12);
          }
        }
      });
    },
  };
};

/** Quienes escuchan: sin capa y en colores apagados, para que el rojo siga siendo de Zenón. */
const crearGente = (gente: Figura[]): Figura => {
  const grupo = new THREE.Group();
  grupo.add(...gente.map((g) => g.grupo));
  return {grupo, aplicar: ({gente: poses}) => gente.forEach((g, i) => g.aplicar(poses![i]))};
};
const crearJovenes = (luz: Luz) => crearGente(['#7f8272', '#8b7a66', '#6d7580'].map((colorTunica, i) => crearPersona(luz, {capa: false, barba: false, colorTunica, semilla: `j${i}`})));

// --- la caverna ---------------------------------------------------------------------------------------------------------

/** Un preso: una persona con una cadena de la cintura a una argolla del suelo, a su espalda. */
const crearPreso = (luz: Luz, rasgos: Rasgos): Figura => {
  const persona = crearPersona(luz, rasgos);
  const m = silueta(luz);
  const cadena = new THREE.Group();
  const eslabones = Array.from({length: 17}, () => malla(pintar(new THREE.TorusGeometry(0.036, 0.0105, 7, 14).scale(1, 1.45, 1), '#77706a'), m));
  const argolla = malla(pintar(new THREE.TorusGeometry(0.07, 0.016, 8, 20), '#77706a'), m, [0.3, 0.05, -0.95]);
  cadena.add(...eslabones, argolla);
  const grupo = new THREE.Group();
  grupo.add(persona.grupo, cadena);
  return {
    grupo,
    aplicar: (pose) => {
      persona.aplicar(pose);
      cadena.visible = pose.suelta !== undefined;
      if (!cadena.visible) return;
      colocar(cadena, pose);
      // tirante de la espalda al suelo; al soltarse cae y queda tendida
      const k = pose.suelta! ** 2;
      const curva = new THREE.CatmullRomCurve3([V(0.05, mezcla(0.3, 0.04, k), mezcla(-0.13, -0.3, k)), V(mezcla(0.13, 0.02, k), mezcla(0.1, 0.03, k), -0.42), V(mezcla(0.22, 0.34, k), 0.035, -0.68), V(0.3, 0.05, -0.93)]);
      eslabones.forEach((e, i) => {
        const u = (i + 0.5) / eslabones.length;
        e.position.copy(curva.getPointAt(u));
        e.quaternion.setFromUnitVectors(V(0, 1, 0), curva.getTangentAt(u)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (i % 2) * (Math.PI / 2)));
      });
    },
  };
};

type Lapiz = CanvasRenderingContext2D;
/** Trazo redondo que pasa por los puntos: patas, brazos, cuello. Todo en metros, con y hacia arriba. */
const trazo = (c: Lapiz, grosor: number, ...[p0, ...resto]: [number, number][]) => {
  c.lineWidth = grosor;
  c.beginPath();
  c.moveTo(...p0);
  resto.forEach((p) => c.lineTo(...p));
  c.stroke();
};
const mancha = (c: Lapiz, x: number, y: number, rx: number, ry = rx, giro = 0) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, giro, 0, Math.PI * 2);
  c.fill();
};
const contorno = (c: Lapiz, puntos: [number, number][]) => {
  // curva cerrada y suave: cada punto es el control entre dos medios
  const medio = (a: [number, number], b: [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  c.beginPath();
  c.moveTo(...medio(puntos[puntos.length - 1], puntos[0]));
  puntos.forEach((p, i) => c.quadraticCurveTo(...p, ...medio(p, puntos[(i + 1) % puntos.length])));
  c.fill();
};
const anforaPlana = (c: Lapiz, x: number, y: number) => {
  contorno(c, [[x - 0.05, y], [x + 0.05, y], [x + 0.2, y + 0.3], [x + 0.21, y + 0.5], [x + 0.06, y + 0.62], [x + 0.06, y + 0.8], [x - 0.06, y + 0.8], [x - 0.06, y + 0.62], [x - 0.21, y + 0.5], [x - 0.2, y + 0.3]]);
  trazo(c, 0.05, [x - 0.1, y + 0.77], [x + 0.1, y + 0.77]);
  for (const l of [-1, 1]) trazo(c, 0.028, [x + l * 0.05, y + 0.72], [x + l * 0.17, y + 0.68], [x + l * 0.17, y + 0.5]);
};
/** Lo que desfila por la pared, mirando a +x: `f`, la fase del paso. */
const siluetas = [
  // un caballo al paso
  (c: Lapiz, f: number) => {
    contorno(c, [[-0.78, 1.2], [-0.72, 0.86], [-0.3, 0.8], [0.15, 0.76], [0.55, 0.84], [0.72, 1.1], [0.62, 1.42], [0.1, 1.32], [-0.35, 1.36], [-0.68, 1.42]]);
    contorno(c, [[0.4, 1.3], [0.62, 0.98], [0.78, 1.2], [0.98, 1.66], [1.02, 1.84], [0.84, 1.92], [0.66, 1.74]]);
    contorno(c, [[0.8, 1.92], [0.98, 1.9], [1.2, 1.62], [1.32, 1.46], [1.24, 1.37], [1.1, 1.42], [0.94, 1.56], [0.8, 1.7]]);
    for (const x of [0.82, 0.9]) contorno(c, [[x - 0.05, 1.86], [x + 0.05, 1.86], [x + 0.03, 2.06]]);
    for (let i = 0; i < 6; i++) trazo(c, 0.09, [0.78 - i * 0.07, 1.86 - i * 0.1], [0.62 - i * 0.07 + 0.03 * Math.sin(f + i), 1.74 - i * 0.1]);
    [[0.5, 0], [0.42, Math.PI], [-0.55, Math.PI * 0.6], [-0.6, Math.PI * 1.6]].forEach(([x, d], i) => {
      const [a, dobla] = [Math.sin(f + d), Math.max(0, Math.cos(f + d))];
      const atras = i > 1 ? -1 : 1; // la rodilla dobla hacia delante y el corvejón, hacia atrás
      const rodilla: [number, number] = [x + 0.17 * a + 0.05 * atras, 0.5 + 0.05 * dobla];
      const casco: [number, number] = [x + 0.3 * a - 0.12 * dobla, 0.06 + 0.17 * dobla];
      trazo(c, 0.2, [x, 0.95], rodilla);
      trazo(c, 0.095, rodilla, casco);
      trazo(c, 0.12, casco, [casco[0] + 0.05, casco[1] - 0.02]);
    });
    trazo(c, 0.12, [-0.72, 1.28], [-0.9, 1.12], [-0.98 + 0.03 * Math.sin(f), 0.8], [-0.95 + 0.06 * Math.sin(f), 0.52]);
  },
  // alguien con un ánfora en la cabeza
  (c: Lapiz, f: number) => {
    const p = Math.sin(f);
    for (const l of [-1, 1]) trazo(c, 0.1, [0, 0.8], [0.03 + 0.15 * l * p, 0.42], [0.27 * l * p, 0.07], [0.27 * l * p + 0.12, 0.05]);
    contorno(c, [[-0.2, 1.46], [0.2, 1.46], [0.17, 1.1], [0.25 + 0.05 * Math.abs(p), 0.38], [-0.25 - 0.05 * Math.abs(p), 0.38], [-0.16, 1.1]]);
    trazo(c, 0.1, [0.02, 1.4], [0.03, 1.56]);
    mancha(c, 0.04, 1.64, 0.115, 0.135);
    trazo(c, 0.08, [-0.15, 1.38], [-0.3, 1.62], [-0.16, 1.92]);
    trazo(c, 0.08, [0.15, 1.38], [0.32, 1.62], [0.16, 1.92]);
    anforaPlana(c, 0.03, 1.77);
  },
  // un pájaro con las alas abiertas en lo alto de una vara
  (c: Lapiz, f: number) => {
    const p = Math.sin(f);
    for (const l of [-1, 1]) trazo(c, 0.1, [0, 0.8], [0.03 + 0.15 * l * p, 0.42], [0.27 * l * p, 0.07], [0.27 * l * p + 0.12, 0.05]);
    contorno(c, [[-0.2, 1.46], [0.2, 1.46], [0.17, 1.1], [0.25, 0.38], [-0.25, 0.38], [-0.16, 1.1]]);
    trazo(c, 0.1, [0.02, 1.4], [0.03, 1.56]);
    mancha(c, 0.04, 1.64, 0.115, 0.135);
    trazo(c, 0.08, [0.1, 1.36], [0.34, 1.2], [0.5, 1.36]);
    trazo(c, 0.045, [0.5, 1.0], [0.5, 2.3]);
    const ala = 0.16 * Math.sin(f * 0.5);
    contorno(c, [[0.28, 2.33], [0.5, 2.24], [0.72, 2.34], [0.86, 2.46], [0.7, 2.5], [0.5, 2.46], [0.2, 2.5], [0.12, 2.4]]);
    contorno(c, [[0.4, 2.4], [0.6, 2.42], [0.42, 2.8 + ala], [0.05, 3.02 + ala], [0.2, 2.7 + ala / 2]]);
    contorno(c, [[0.45, 2.42], [0.62, 2.42], [0.72, 2.84 + ala], [0.56, 3.1 + ala], [0.46, 2.7 + ala / 2]]);
  },
] as const;

/** La sombra de quien está ante la pared: de espaldas, con la capa hasta los pies. */
const sombraPropia = (c: Lapiz, seg: number) => {
  const s = 1.45 + 0.5 * suave(0, 6, seg); // crece, como si el fuego se acercara
  c.scale(s, s);
  contorno(c, [[-0.12, 1.5], [0.12, 1.5], [0.27, 1.38], [0.3, 1.0], [0.33, 0.4], [0.4, -0.4], [-0.4, -0.4], [-0.34, 0.4], [-0.3, 1.0], [-0.27, 1.38]]);
  trazo(c, 0.12, [0, 1.42], [0, 1.6]);
  mancha(c, 0, 1.68, 0.115, 0.145);
};

/** Las sombras de la pared: se dibujan en un lienzo plano que el sombreador de la cueva (tierra.ts) resta de la luz del fuego. */
const crearSombras = (luz: Luz): Figura => {
  const lienzo = document.createElement('canvas');
  const PX = 150; // píxeles por metro
  [lienzo.width, lienzo.height] = [Math.round(PARED.ancho * PX), Math.round(PARED.alto * PX)];
  const c = lienzo.getContext('2d')!;
  const textura = new THREE.CanvasTexture(lienzo);
  luz.uDesfile.value = textura;
  return {
    grupo: new THREE.Group(),
    aplicar: ({t, desfile}) => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#000';
      c.fillRect(0, 0, lienzo.width, lienzo.height);
      c.fillStyle = c.strokeStyle = '#fff';
      c.lineCap = c.lineJoin = 'round';
      c.filter = 'blur(4px)';
      // metros desde el suelo y el centro de la pared
      const enPared = (x: number, y: number) => c.setTransform(PX, 0, 0, -PX, (x + PARED.ancho / 2) * PX, lienzo.height - (y - (PARED.y - PARED.alto / 2)) * PX);
      if (desfile!.sola) {
        enPared(0.25, 0);
        sombraPropia(c, desfile!.seg);
      } else {
        const [VUELTA, PASO] = [12, 0.62];
        for (const [i, atras] of [0, 2, 3.5, 6, 8, 9.5].entries()) {
          const x = ((((-0.75 - atras + t * PASO + VUELTA / 2) % VUELTA) + VUELTA) % VUELTA) - VUELTA / 2;
          enPared(x, 0.55 + 0.03 * Math.abs(Math.sin(t * 4 + i)));
          siluetas[i % 3](c, t * 4 + i);
        }
      }
      c.filter = 'none';
      textura.needsUpdate = true;
    },
  };
};

// --- la tinaja de Diógenes ------------------------------------------------------------------------------------------------

/** Tinaja tumbada, con la boca hacia +z del grupo, calzada con dos piedras; el bastón se apoya en ella. */
const crearTinaja = (luz: Luz): Figura => {
  const m = silueta(luz);
  const grupo = new THREE.Group();
  // cuerpo de huevo alargado, cuello marcado, labio grueso y la pared de dentro
  const perfil = [[0.04, -1.32], [0.17, -1.3], [0.24, -1.18], [0.42, -0.8], [0.56, -0.35], [0.6, 0.05], [0.56, 0.4], [0.47, 0.62], [0.41, 0.7], [0.41, 0.76], [0.52, 0.8], [0.54, 0.86], [0.5, 0.9], [0.42, 0.88], [0.37, 0.76], [0.42, 0.62], [0.52, 0.3], [0.54, 0], [0.4, -0.6]].map(([r, y]) => new THREE.Vector2(r, y));
  const barro = new THREE.LatheGeometry(new THREE.SplineCurve(perfil).getPoints(150), 80);
  // tres cordones en relieve, como los que llevaban para atar la soga
  deformar(barro, (p) => {
    const cordon = [-0.55, 0.0, 0.42].reduce((s, y) => s + 0.018 * Math.exp(-(((p.y - y) / 0.028) ** 2)), 0);
    const r = Math.hypot(p.x, p.z);
    if (r > 0.45 || p.y < -0.4) p.set(p.x * (1 + cordon / r), p.y, p.z * (1 + cordon / r));
  });
  pintar(barro, (p) => tono(COLOR.barro, COLOR.maderaOscura, 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(p.y * 5 + 2 * Math.sin(p.x * 6 + p.z * 4)))).multiplyScalar(Math.hypot(p.x, p.z) < 0.5 && p.y > -0.4 && p.y < 0.72 ? 0.3 : 1));
  const cuerpo = malla(barro, m, [0, 0.58, -0.3]);
  cuerpo.rotation.x = Math.PI / 2 - 0.06;
  grupo.add(cuerpo);
  for (const [x, z] of [[-0.45, 0.15], [0.45, 0.1], [0.38, -0.95], [-0.38, -0.9]] as const) grupo.add(malla(pintar(deformar(esfera(0.17, 0.13, 0.15, 12), (p) => p.multiplyScalar(1 + 0.15 * Math.sin(p.x * 30 + z * 9))), '#7d7569'), m, [x, 0.07, z]));
  grupo.add(vara(m, (u) => 0.02 - 0.004 * u, COLOR.maderaClara, [V(0.98, 0, 0.42), V(0.81, 0.6, 0.3), V(0.6, 1.24, 0.14), V(0.52, 1.5, 0.08)]));
  const sombra = crearSombraLarga(luz);
  sombra.position.z = -0.35;
  grupo.add(sombra);
  return {
    grupo,
    aplicar: (pose) => {
      colocar(grupo, pose);
      tenderSombra(sombra, luz.uSol.value as THREE.Vector3, pose.giro[1], 2, 4.4);
    },
  };
};

export const figuras: Record<EnSilueta, (luz: Luz) => Figura> = {Zenon: crearPersona, Barco: crearBarco, Barca: crearBarca, Restos: crearRestos, Jovenes: crearJovenes,
  Liberado: (luz) => crearPreso(luz, {barba: false, colorTunica: '#9a8a70', semilla: 'l'}),
  Prisioneros: (luz) => crearGente(['#6f6a62', '#7a6857'].map((colorTunica, i) => crearPreso(luz, {capa: false, barba: i === 0, colorTunica, semilla: `p${i}`}))),
  Sombras: crearSombras,
  Diogenes: (luz) => crearPersona(luz, {capa: false, canas: 1.15, colorTunica: '#8d8371', semilla: 'd'}),
  Alejandro: (luz) => crearPersona(luz, {barba: false, diadema: true, colorTunica: '#cdbb96', semilla: 'a'}),
  Tinaja: crearTinaja,
};
