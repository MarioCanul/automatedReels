// Piezas de dibujo comunes a personajes y escenario: material con sombreado de dibujo, color por vértice y tubos
// flexibles (brazos, piernas, cola, antenas, bufanda) que se vuelven a curvar en cada fotograma.
import * as THREE from 'three';
import {estilo} from '../estilo.ts';

const a = estilo.narrado.animada;

export const suave = (desde: number, hasta: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - desde) / (hasta - desde)));
  return t * t * (3 - 2 * t);
};

/** Rampa de luz: dos tonos con un paso corto entre ellos, en lugar del degradado realista. */
const crearRampa = () => {
  const n = 64;
  const {sombra, corte, suavidad} = a.sombreado;
  const datos = new Uint8Array(n).map((_, i) => Math.round(255 * (sombra + (1 - sombra) * suave(corte - suavidad, corte + suavidad, i / (n - 1)))));
  const t = new THREE.DataTexture(datos, n, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};

const contorno = (grosor: number) => ({thickness: grosor, color: new THREE.Color(a.contorno.color).toArray(), visible: grosor > 0});

/** Material de dibujo. `grosor` 0 = sin línea de contorno (rasgos de la cara, brillos). */
export const material = (color: string | null, grosor: number = a.contorno.personajes, extra: THREE.MeshToonMaterialParameters = {}) => {
  const m = new THREE.MeshToonMaterial({color: color ?? '#ffffff', vertexColors: color === null, gradientMap: crearRampa(), ...extra});
  m.userData.outlineParameters = contorno(grosor);
  return m;
};

/** Color plano, sin luz ni contorno: ojos, brillos y resplandores. */
export const plano = (color: string, extra: THREE.MeshBasicMaterialParameters = {}) => {
  const m = new THREE.MeshBasicMaterial({color, ...extra});
  m.userData.outlineParameters = contorno(0);
  return m;
};

/** Pinta cada vértice: con un color fijo o según su posición. Devuelve la misma geometría. */
export const pintar = (g: THREE.BufferGeometry, color: string | ((p: THREE.Vector3) => THREE.Color)) => {
  const pos = g.getAttribute('position');
  const fijo = typeof color === 'string' ? new THREE.Color(color) : null;
  const datos = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) (fijo ?? (color as (p: THREE.Vector3) => THREE.Color)(p.fromBufferAttribute(pos, i))).toArray(datos, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(datos, 3));
  return g;
};

/** Mueve cada vértice y recalcula las normales. */
export const deformar = (g: THREE.BufferGeometry, f: (p: THREE.Vector3) => void) => {
  const pos = g.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    f(p.fromBufferAttribute(pos, i));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
};

export const esfera = (rx: number, ry = rx, rz = rx, detalle = 32) => new THREE.SphereGeometry(1, detalle, Math.round(detalle * 0.7)).scale(rx, ry, rz);

export const malla = (g: THREE.BufferGeometry, m: THREE.Material, pos: [number, number, number] = [0, 0, 0], sombra = true) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(...pos);
  o.castShadow = sombra;
  o.receiveShadow = sombra;
  return o;
};

export type Tubo = {malla: THREE.Mesh; poner: (puntos: THREE.Vector3[]) => void};

/**
 * Tubo de radio variable con puntas redondas que pasa por los puntos dados. `radio(u)` y `color(u)` van de la base
 * (0) a la punta (1); `achatado` < 1 lo hace cinta. Los anillos se juntan en las puntas para redondearlas.
 */
export const crearTubo = (m: THREE.Material, radio: (u: number) => number, {color, achatado = 1, anillos = 26, lados = 14}: {color?: (u: number) => string | THREE.Color; achatado?: number; anillos?: number; lados?: number} = {}): Tubo => {
  const g = new THREE.BufferGeometry();
  const total = (anillos + 1) * lados;
  const pos = new THREE.BufferAttribute(new Float32Array(total * 3), 3);
  g.setAttribute('position', pos);
  const us = Array.from({length: anillos + 1}, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * i) / anillos));
  if (color) {
    const c = new Float32Array(total * 3);
    us.forEach((u, i) => {
      const k = new THREE.Color(color(u));
      for (let j = 0; j < lados; j++) k.toArray(c, (i * lados + j) * 3);
    });
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const caras: number[] = [];
  for (let i = 0; i < anillos; i++) {
    for (let j = 0; j < lados; j++) {
      const [p, q] = [i * lados + j, i * lados + ((j + 1) % lados)];
      caras.push(p, p + lados, q, q, p + lados, q + lados);
    }
  }
  g.setIndex(caras);
  const o = malla(g, m);
  o.frustumCulled = false; // su geometría cambia en cada fotograma: la caja envolvente quedaría vieja
  return {
    malla: o,
    poner: (puntos) => {
      const curva = new THREE.CatmullRomCurve3(puntos);
      const largo = curva.getLength();
      const [t, n, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      curva.getTangent(0, t);
      // normal de partida perpendicular al tubo; luego se arrastra de anillo en anillo para que no se retuerza
      n.set(0, 0, 1);
      if (Math.abs(t.z) > 0.9) n.set(1, 0, 0);
      us.forEach((u, i) => {
        curva.getPointAt(u, c);
        curva.getTangentAt(u, t);
        n.addScaledVector(t, -n.dot(t)).normalize();
        b.crossVectors(t, n);
        const r = radio(u);
        const punta = Math.min(1, (Math.min(u, 1 - u) * largo) / r);
        const real = r * Math.sqrt(Math.max(0, 1 - (1 - punta) ** 2));
        for (let j = 0; j < lados; j++) {
          const ang = (2 * Math.PI * j) / lados;
          const [x, y] = [Math.cos(ang) * real, Math.sin(ang) * real * achatado];
          pos.setXYZ(i * lados + j, c.x + b.x * x + n.x * y, c.y + b.y * x + n.y * y, c.z + b.z * x + n.z * y);
        }
      });
      pos.needsUpdate = true;
      g.computeVertexNormals();
    },
  };
};
