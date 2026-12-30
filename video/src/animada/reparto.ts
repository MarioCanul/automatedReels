// El reparto en 3D: cada personaje es un grupo de three.js y una función `aplicar(pose)`. Los diseños siguen las
// fichas de .claude/skills/crear-video/references/canal-lumi.md. El cuerpo son piezas rígidas; brazos, piernas, cola y
// bufanda son tubos que se curvan entre el cuerpo y donde estén manos y pies, así no se ven juntas de articulación.
import * as THREE from 'three';
import {crearTubo, deformar, esfera, malla, material, pintar, plano, suave, type Tubo} from './piezas.ts';
import type {DelBosque} from './guion.ts';
import {random} from 'remotion';
import type {Punto} from './mapa.ts';
import type {Cara, Pose} from './poses.ts';

export type Personaje = {grupo: THREE.Group; aplicar: (pose: Pose, camara: THREE.Camera) => void};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lados = [-1, 1] as const; // −1: a la izquierda de la cámara con el personaje de frente
const TINTA = '#3a1f1c';

// La bufanda es la misma tela puesta o suelta: verde, con dos franjas claras y flecos en cada punta.
const [VERDE, FRANJA] = ['#57ab72', '#d8efc4'];
const franjas = (u: number) => (Math.abs(u - 0.62) < 0.055 || Math.abs(u - 0.8) < 0.055 ? FRANJA : VERDE); // u: hacia la punta
/** Cuatro flecos que siguen a la punta de la tela: `poner(punta, anterior, medio ancho)`. */
const crearFlecos = () => {
  const hilos = [-0.75, -0.25, 0.25, 0.75].map((k) => ({k, t: crearTubo(material(VERDE), () => 0.0085, {anillos: 6, lados: 8})}));
  return {
    mallas: hilos.map(({t}) => t.malla),
    poner: (punta: THREE.Vector3, anterior: THREE.Vector3, ancho: number) => {
      const d = punta.clone().sub(anterior).normalize();
      const lado = V(-d.y, d.x, 0).normalize().multiplyScalar(ancho);
      for (const {k, t} of hilos) {
        const a = punta.clone().addScaledVector(d, -0.012).addScaledVector(lado, k);
        t.poner([a, a.clone().addScaledVector(d, 0.025), a.clone().addScaledVector(d, 0.05).addScaledVector(lado, k * 0.25)]);
      }
    },
  };
};

/** Punto donde se dobla un brazo o una pierna de largo `largo` entre a y b, hacia `polo`. */
const codo = (a: THREE.Vector3, b: THREE.Vector3, largo: number, polo: THREE.Vector3) => {
  const d = a.distanceTo(b);
  const saliente = Math.sqrt(Math.max(0, (largo / 2) ** 2 - (d / 2) ** 2));
  return a.clone().lerp(b, 0.5).addScaledVector(polo.clone().normalize(), saliente);
};

/** Coloca un grupo en un punto de la cabeza mirando hacia fuera desde su centro (a la altura `centro`). */
const pegar = (padre: THREE.Object3D, punto: THREE.Vector3, centro: number) => {
  const g = new THREE.Group();
  g.position.copy(punto);
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(punto, V(0, centro, 0), V(0, 1, 0)));
  padre.add(g);
  return g;
};

type DatosCara = {
  centro: number; // altura del centro de la cabeza
  superficie: (d: THREE.Vector3) => THREE.Vector3; // punto de la cabeza en una dirección
  ojo: {dir: Punto; rx: number; ry: number; iris: string};
  ceja: {alto: number; color: string};
  boca: {ancho: number; y: number; en: (x: number, y: number) => THREE.Vector3};
};

/** Ojos, cejas y boca pegados a la superficie de una cabeza; devuelve cómo ponerles una expresión. */
const crearCara = (cabeza: THREE.Object3D, {centro, superficie, ojo, ceja, boca}: DatosCara) => {
  const pegado = (d: THREE.Vector3) => pegar(cabeza, superficie(d), centro);
  const negro = plano(TINTA);
  const blanco = plano('#ffffff');
  const ojos = lados.map((s) => {
    const g = pegado(V(s * ojo.dir[0], ojo.dir[1], ojo.dir[2]));
    const disco = (rx: number, ry: number, m: THREE.Material, x: number, y: number, z: number) => {
      const o = malla(esfera(rx, ry, 0.004, 24), m, [x, y, z], false);
      return o;
    };
    g.add(malla(esfera(ojo.rx, ojo.ry, 0.012, 28), negro, [0, 0, 0], false));
    const pupila = new THREE.Group();
    pupila.add(
      disco(ojo.rx * 0.84, ojo.ry * 0.82, plano(ojo.iris), 0, -ojo.ry * 0.1, 0.0115),
      disco(ojo.rx * 0.62, ojo.ry * 0.66, negro, 0, -ojo.ry * 0.0, 0.0135),
      disco(ojo.rx * 0.27, ojo.ry * 0.25, blanco, -ojo.rx * 0.28, ojo.ry * 0.36, 0.0165),
      disco(ojo.rx * 0.13, ojo.ry * 0.12, blanco, ojo.rx * 0.3, -ojo.ry * 0.34, 0.0165),
    );
    g.add(pupila);
    return {g, pupila};
  });
  const cejas = lados.map((s) => {
    const g = pegado(V(s * ojo.dir[0] * 0.95, ojo.dir[1] + ceja.alto, ojo.dir[2]));
    const t = crearTubo(plano(ceja.color), (u) => ojo.rx * (0.12 + 0.08 * Math.sin(Math.PI * u)), {anillos: 12, lados: 8});
    const w = ojo.rx * 0.62;
    t.poner([V(-w, -w * 0.12, 0.004), V(0, w * 0.2, 0.006), V(w, -w * 0.12, 0.004)]);
    t.malla.castShadow = false;
    g.add(t.malla);
    return {g, y: g.position.y, giro: g.quaternion.clone(), s};
  });
  const labio = crearTubo(negro, () => boca.ancho * 0.1, {anillos: 14, lados: 8});
  labio.malla.castShadow = false;
  const abierta = malla(esfera(boca.ancho * 0.62, boca.ancho * 0.7, 0.006, 24), plano('#7a2b33'), [0, 0, 0], false);
  const lengua = malla(esfera(boca.ancho * 0.4, boca.ancho * 0.3, 0.004, 20), plano('#f08a8f'), [0, 0, 0], false);
  cabeza.add(labio.malla, abierta, lengua);

  // ojos y cejas son planos: vistos casi de canto asomarían fuera de la cabeza, así que se estrechan hasta desaparecer
  const deFrente = (o: THREE.Object3D, camara: THREE.Camera) =>
    suave(0.08, 0.42, o.getWorldDirection(V(0, 0, 0)).dot(camara.position.clone().sub(o.getWorldPosition(V(0, 0, 0))).normalize()));

  return (c: Cara, camara: THREE.Camera) => {
    ojos.forEach(({g, pupila}) => {
      const k = deFrente(g, camara);
      g.visible = k > 0.02;
      g.scale.set(Math.max(0.02, k) * c.ojos * (1 + 0.12 * c.parpadeo), Math.max(0.09, c.ojos * (1 - c.parpadeo)), 1);
      pupila.visible = c.parpadeo < 0.75;
      pupila.position.set(c.mirar[0] * ojo.rx * 0.22, c.mirar[1] * ojo.ry * 0.16, 0);
    });
    cejas.forEach(({g, y, giro, s}) => {
      const k = deFrente(g, camara);
      g.visible = k > 0.02;
      g.scale.x = Math.max(0.02, k);
      g.position.y = y + c.cejas * ojo.ry * 0.45;
      g.quaternion.copy(giro).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -s * c.pena * 0.5));
    });
    const y = boca.y - c.boca * boca.ancho * 0.12;
    labio.poner([-1, -0.5, 0, 0.5, 1].map((x) => boca.en(x * boca.ancho, y + c.sonrisa * boca.ancho * (0.42 * x * x - 0.2))));
    const hay = c.boca > 0.04;
    abierta.visible = lengua.visible = hay;
    if (hay) {
      const alto = boca.ancho * 0.7 * c.boca;
      abierta.scale.y = c.boca;
      abierta.position.copy(boca.en(0, y - alto * 0.75 - c.sonrisa * boca.ancho * 0.12));
      lengua.scale.y = c.boca;
      lengua.position.copy(abierta.position).add(V(0, -alto * 0.45, 0.005));
    }
  };
};

const girar = (o: THREE.Object3D, [cabeceo, giro, ladeo]: Punto) => o.rotation.set(cabeceo, giro, ladeo, 'YXZ');

export const crearZorrito = (): Personaje => {
  const [NARANJA, CREMA, MARRON] = ['#f28c3a', '#fff4e2', '#5b3527'];
  const [naranja, crema, marron, rosado] = [NARANJA, CREMA, MARRON, '#ffdcc4'].map((c) => new THREE.Color(c));
  const pintado = material(null);
  const tela = material(VERDE);
  const grupo = new THREE.Group();

  // --- torso: pera con la barriga clara
  const torso = new THREE.Group();
  const formaTorso = (p: THREE.Vector3) => {
    const abajo = suave(0.6, -0.8, p.y);
    p.set(p.x * (0.115 + 0.045 * abajo), p.y * 0.19 + 0.16, p.z * (0.1 + 0.04 * abajo));
  };
  const gTorso = new THREE.SphereGeometry(1, 64, 48);
  pintar(gTorso, (p) => naranja.clone().lerp(crema, suave(0.02, 0.1, p.z - 0.45 - 0.9 * p.x * p.x - 0.25 * (p.y + 0.2) ** 2)));
  torso.add(malla(deformar(gTorso, formaTorso), pintado));

  // --- bufanda: vuelta al cuello y dos puntas que cuelgan
  const vuelta = malla(new THREE.TorusGeometry(0.098, 0.05, 18, 40).rotateX(Math.PI / 2).scale(1.08, 0.85, 1), tela, [0, 0.335, 0.005]);
  vuelta.rotation.x = 0.12;
  const puntas = [0, 1].map(() => ({...crearTubo(material(null), (u) => 0.026 + 0.018 * u, {achatado: 0.3, anillos: 60, color: franjas}), flecos: crearFlecos()}));
  const bufanda = new THREE.Group();
  bufanda.add(vuelta, malla(esfera(0.04, 0.036, 0.034, 20), tela, [0.05, 0.315, 0.125]), ...puntas.flatMap((p) => [p.malla, ...p.flecos.mallas]));
  torso.add(bufanda);

  // --- cabeza ancha de mejillas, con la máscara clara bajo los ojos
  const cabeza = new THREE.Group();
  cabeza.position.set(0, 0.36, 0.005);
  const R = 0.25;
  const formaCabeza = (p: THREE.Vector3) => {
    const mejilla = Math.exp(-(((p.y + 0.3) / 0.35) ** 2));
    const menton = suave(-0.45, -1, p.y);
    p.set(p.x * R * (1.08 + 0.14 * mejilla) * (1 - 0.2 * menton), p.y * R * 0.92 + 0.2, p.z * R * (0.94 + 0.05 * mejilla));
  };
  const superficie = (d: THREE.Vector3) => {
    const p = d.clone().normalize();
    formaCabeza(p);
    return p;
  };
  const gCabeza = new THREE.SphereGeometry(1, 220, 150);
  pintar(gCabeza, (p) => {
    // el naranja baja en cuña entre los ojos hasta la nariz; lo claro sube por las mejillas
    const x = Math.abs(p.x);
    const limite = -0.42 + 0.34 * suave(0.12, 0.62, x) - 0.1 * suave(0.75, 1, x) - 0.7 * suave(0.25, -0.55, p.z);
    return naranja.clone().lerp(crema, suave(0.02, -0.02, p.y - limite));
  });
  cabeza.add(malla(deformar(gCabeza, formaCabeza), pintado));
  const hocico = {c: V(0, 0.115, 0.215), r: V(0.082, 0.056, 0.068)};
  const enHocico = (x: number, y: number) => {
    const [u, v] = [x / hocico.r.x, (y - hocico.c.y) / hocico.r.y];
    return V(x, y, hocico.c.z + hocico.r.z * Math.sqrt(Math.max(0.02, 1 - u * u - v * v)) + 0.004);
  };
  cabeza.add(
    malla(esfera(hocico.r.x, hocico.r.y, hocico.r.z), material(CREMA, 0), hocico.c.toArray()),
    malla(esfera(0.03, 0.021, 0.02, 20), plano(TINTA), [0, 0.146, 0.279]),
    malla(esfera(0.009, 0.005, 0.004, 12), plano('#ffffff'), [-0.008, 0.156, 0.297], false),
  );
  // mejillas: rubor y mechones claros que salen hacia los lados
  const rubor = plano('#f59a8c', {transparent: true, opacity: 0.55, depthWrite: false});
  for (const s of lados) {
    pegar(cabeza, superficie(V(s * 0.72, -0.26, 0.66)), 0.2).add(malla(esfera(0.034, 0.022, 0.004, 24), rubor, [0, 0, 0.002], false));
    [0, 1].forEach((k) => {
      const t = crearTubo(material(CREMA), (u) => 0.066 * (1 - u) ** 0.8 + 0.002, {anillos: 18, lados: 14, achatado: 0.7});
      const y = 0.15 - k * 0.045;
      t.poner([V(s * 0.17, y + 0.02, 0.03), V(s * (0.25 - k * 0.02), y, 0.03), V(s * (0.335 - k * 0.045), y - 0.022 - k * 0.012, 0.015)]);
      cabeza.add(t.malla);
    });
  }
  // mechón de la frente
  [-1, 0, 1].forEach((k) => {
    const t = crearTubo(material(NARANJA), (u) => 0.024 * (1 - 0.9 * u), {anillos: 12, lados: 10});
    t.poner([V(k * 0.022, 0.41, 0.03), V(k * 0.034, 0.455 - Math.abs(k) * 0.01, 0.045), V(k * 0.058 + 0.008, 0.482 - Math.abs(k) * 0.02, 0.07)]);
    cabeza.add(t.malla);
  });
  // orejas grandes de punta oscura
  const orejas = lados.map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 0.155, 0.365, -0.005);
    const ancho = (u: number) => 0.092 * Math.pow(1 - u, 0.72) * (1 + 0.5 * u) * (0.72 + 0.28 * suave(0, 0.22, u));
    const perfil = Array.from({length: 61}, (_, i) => new THREE.Vector2(ancho(i / 60), (i / 60) * 0.235));
    const oreja = new THREE.LatheGeometry(perfil, 96);
    pintar(oreja, (p) => {
      // el interior claro va pintado en la cara de delante: un triángulo que se estrecha con la oreja
      const u = p.y / 0.235;
      const dentro = p.z > 0 ? suave(0.03, -0.03, Math.abs(p.x) / Math.max(0.01, ancho(u)) - 0.62) * suave(0.86, 0.8, u) : 0;
      return naranja.clone().lerp(marron, suave(0.13, 0.145, p.y + 0.12 * Math.abs(p.x))).lerp(rosado, dentro);
    });
    oreja.scale(1, 1, 0.5).computeVertexNormals();
    g.add(malla(oreja, pintado));
    cabeza.add(g);
    return {g, s};
  });
  const cara = crearCara(cabeza, {
    centro: 0.2,
    superficie,
    ojo: {dir: [0.45, 0.0, 0.88], rx: 0.053, ry: 0.07, iris: '#e08f2c'},
    ceja: {alto: 0.44, color: MARRON},
    boca: {ancho: 0.034, y: 0.103, en: enHocico},
  });
  torso.add(cabeza);
  grupo.add(torso);

  // --- extremidades y cola
  const pata = material(null);
  const brazos = lados.map(() => crearTubo(pata, (u) => 0.036 + 0.008 * suave(0.6, 1, u), {anillos: 40, color: (u) => (u > 0.6 ? MARRON : NARANJA)}));
  const piernas = lados.map(() => crearTubo(pata, (u) => 0.056 - 0.012 * u, {anillos: 40, color: (u) => (u > 0.42 ? MARRON : NARANJA)}));
  const pies = lados.map(() => malla(esfera(0.056, 0.04, 0.082, 26), material(MARRON)));
  const cola = crearTubo(pintado, (u) => 0.032 + 0.08 * Math.sin(Math.PI * u ** 1.35), {color: (u) => (u > 0.66 ? CREMA : NARANJA), anillos: 90, lados: 28});
  grupo.add(...[...brazos, ...piernas].map((t: Tubo) => t.malla), ...pies, cola.malla);

  const enGrupo = (o: THREE.Object3D, v: THREE.Vector3) => grupo.worldToLocal(o.localToWorld(v));
  return {
    grupo,
    aplicar: (p, camara) => {
      grupo.position.set(...p.base);
      grupo.rotation.y = p.giro;
      const alto = 0.25 + p.cadera;
      torso.position.set(0, alto, 0);
      torso.scale.set(1 + p.aplasta * 0.5, 1 - p.aplasta, 1 + p.aplasta * 0.5);
      girar(torso, p.torso);
      girar(cabeza, p.cabeza);
      bufanda.visible = p.bufanda;
      orejas.forEach(({g, s}) => g.rotation.set(-0.12 - p.orejas * 0.55, s * 0.25, -s * (0.3 + p.orejas * 0.95)));
      grupo.updateMatrixWorld(true);
      cara(p.cara, camara);
      lados.forEach((s, i) => {
        const hombro = V(s * 0.1, 0.265, 0.01);
        const [mx, my, mz] = p.manos[i];
        const [desde, hasta] = [enGrupo(torso, hombro.clone()), enGrupo(torso, hombro.clone().add(V(s * mx, my, mz)))];
        brazos[i].poner([desde, codo(desde, hasta, 0.24, V(s * 0.7, -0.2, -0.7)), hasta]);
        const [cadera, pie] = [enGrupo(torso, V(s * 0.075, 0.03, 0)), V(...p.pies[i])];
        const tobillo = pie.clone().add(V(0, 0.045, -0.012));
        piernas[i].poner([cadera, codo(cadera, tobillo, 0.25, V(s * (0.15 - p.rodillas), 0, 1)), tobillo]);
        pies[i].position.copy(pie).add(V(0, 0.036, 0.022));
        pies[i].rotation.set(p.puntas[i], s * 0.18, 0, 'YXZ');
      });
      const {alza, onda, fase} = p.cola;
      cola.poner(
        [0, 1, 2, 3, 4].map((k) => {
          const u = k / 4;
          const x = onda * 3 * u * u * Math.sin(fase - k * 0.6);
          return enGrupo(torso, V(x + 0.17 * u, 0.05 - 0.06 * Math.sin(Math.PI * u) + alza * 0.5 * u * u, -0.1 - 0.3 * Math.sin((Math.PI / 2) * u) + alza * 0.05 * u));
        }),
      );
      puntas.forEach((t, k) => {
        const vaiven = onda * 1.2 * Math.sin(fase * 0.8 - 1 - k);
        const caida = [V(0.05 + k * 0.012, 0.31, 0.135), V(0.045 + k * 0.05 + vaiven * 0.4, 0.25, 0.158 - k * 0.012), V(0.03 + k * 0.09 + vaiven, 0.19 + k * 0.022, 0.165 - k * 0.026), V(0.018 + k * 0.118 + vaiven * 1.5, 0.125 + k * 0.045, 0.17 - k * 0.036)];
        t.poner(caida);
        t.flecos.poner(caida[3], caida[2], 0.036);
      });
    },
  };
};

export const crearLumi = (): Personaje => {
  const [CREMA, ORO] = ['#f8e5c8', '#ffb02a'];
  const grupo = new THREE.Group();
  const cuerpo = new THREE.Group();
  const R = 0.135;
  const cabeza = new THREE.Group();
  cabeza.position.set(0, 0.06, 0);
  const superficie = (d: THREE.Vector3) => d.clone().normalize().multiply(V(R * 1.06, R * 0.96, R)).add(V(0, 0.1, 0));
  cabeza.add(malla(esfera(R * 1.06, R * 0.96, R, 40), material(CREMA), [0, 0.1, 0]));
  const rubor = plano('#f7968f', {transparent: true, opacity: 0.7, depthWrite: false});
  for (const s of lados) {
    pegar(cabeza, superficie(V(s * 0.68, -0.32, 0.7)), 0.1).add(malla(esfera(0.021, 0.014, 0.003, 20), rubor, [0, 0, 0.002], false));
  }
  const antenas = lados.map(() => crearTubo(material('#4b2e2a', 0.0012), () => 0.0062, {anillos: 40, lados: 8}));
  cabeza.add(...antenas.map((t) => t.malla));
  const cara = crearCara(cabeza, {
    centro: 0.1,
    superficie,
    ojo: {dir: [0.42, 0.0, 0.9], rx: 0.031, ry: 0.042, iris: '#8a5a3a'},
    ceja: {alto: 0.42, color: '#8a5a3a'},
    boca: {ancho: 0.022, y: 0.055, en: (x, y) => V(x, y, R * Math.sqrt(Math.max(0, 1 - (x / (R * 1.06)) ** 2 - ((y - 0.1) / (R * 0.96)) ** 2)) + 0.003)},
  });

  // barriga: brilla con luz propia; el resplandor es un disco que siempre mira a la cámara
  const barriga = malla(pintar(esfera(0.085, 0.115, 0.082, 36), (p) => new THREE.Color(ORO).lerp(new THREE.Color('#ffe58a'), suave(0.02, -0.1, p.y))), material(null, undefined, {emissive: '#ff9a1f', emissiveIntensity: 0.22}), [0, -0.055, -0.012]);
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 128;
  const ctx = lienzo.getContext('2d')!;
  const halo = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  [[0, 0.95], [0.3, 0.5], [0.65, 0.14], [1, 0]].forEach(([u, k]) => halo.addColorStop(u, `rgba(255,221,96,${k})`));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);
  const resplandor = malla(new THREE.PlaneGeometry(0.95, 0.95), plano('#ffffff', {map: new THREE.CanvasTexture(lienzo), transparent: true, depthWrite: false, fog: false}), [0, -0.05, -0.06], false);

  // sin contorno de tinta: al ser translúcidas se vería oscuro por detrás; el borde es un aro verde
  const ala = plano('#d6f7dc', {transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false});
  const borde = plano('#79bf93');
  const alas = lados.flatMap((s) =>
    [0, 1].map((k) => {
      const g = new THREE.Group();
      g.position.set(s * 0.035, 0.0 - k * 0.03, -0.07);
      const [rx, ry, x] = [0.14 - k * 0.035, 0.062 - k * 0.014, s * (0.135 - k * 0.032)];
      g.add(
        malla(esfera(rx, ry, 0.003, 30), ala, [x, 0, 0], false),
        ...[1, 0.5].map((r) => malla(new THREE.TorusGeometry(1, 0.02, 8, 48).scale(rx * r, ry * r, 0.1), borde, [x * (0.4 + 0.6 * r), 0, 0], false)),
      );
      cuerpo.add(g);
      return {g, s, k};
    }),
  );
  const fino = material('#6b4433', 0.0014);
  const brazos = lados.map(() => crearTubo(fino, (u) => 0.0105 + 0.006 * suave(0.8, 1, u), {anillos: 18, lados: 10}));
  const piernas = lados.map(() => crearTubo(fino, (u) => 0.0105 + 0.008 * suave(0.8, 1, u), {anillos: 18, lados: 10}));
  cuerpo.add(cabeza, barriga, ...[...brazos, ...piernas].map((t) => t.malla));
  grupo.add(cuerpo, resplandor);

  return {
    grupo,
    aplicar: (p, camara) => {
      grupo.position.set(...p.base);
      grupo.rotation.y = p.giro;
      cuerpo.scale.set(1 + p.aplasta * 0.5, 1 - p.aplasta, 1 + p.aplasta * 0.5);
      girar(cuerpo, p.torso);
      girar(cabeza, p.cabeza);
      grupo.updateMatrixWorld(true);
      cara(p.cara, camara);
      const vaiven = Math.sin(p.cola.fase) * p.cola.onda;
      antenas.forEach((t, i) => {
        const s = lados[i];
        // sube en arco hacia fuera y acaba en espiral
        const espiral = Array.from({length: 9}, (_, k) => {
          const [ang, r] = [Math.PI * (1.05 - 0.23 * k), 0.034 * (1 - k * 0.095)];
          return V(s * (0.128 + r * Math.cos(ang) * 1 + vaiven), 0.352 + r * Math.sin(ang), 0.02);
        });
        t.poner([V(s * 0.035, 0.22, 0.03), V(s * 0.062 + vaiven * 0.3, 0.28, 0.025), ...espiral]);
      });
      alas.forEach(({g, s, k}) => {
        const batir = Math.sin(p.aleteo - k * 0.5);
        g.rotation.set(0, s * (0.35 + 0.45 * batir), s * (0.5 - k * 0.75 + 0.35 * batir));
      });
      lados.forEach((s, i) => {
        const [mx, my, mz] = p.manos[i];
        const hombro = V(s * 0.062, 0.012, 0.03);
        const mano = hombro.clone().add(V(s * mx, my, mz).multiplyScalar(0.55));
        brazos[i].poner([hombro, codo(hombro, mano, 0.13, V(s, -0.3, 0)), mano]);
        const cadera = V(s * 0.034, -0.145, 0);
        const pie = cadera.clone().add(V(s * 0.012, -0.075, -0.012 + 0.012 * Math.sin(p.cola.fase + i)));
        piernas[i].poner([cadera, codo(cadera, pie, 0.085, V(0, 0, 1)), pie]);
      });
      grupo.updateMatrixWorld(true);
      // el disco cuelga del grupo: se le quita su giro para que mire a la cámara
      resplandor.quaternion.copy(grupo.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(camara.quaternion);
      const pulso = 1 + 0.06 * Math.sin(p.cola.fase * 0.7);
      resplandor.scale.setScalar(pulso);
    },
  };
};

/** La bufanda suelta: una cinta que ondea en el aire o cuelga sobre las flores. */
export const crearBufanda = (): Personaje => {
  const grupo = new THREE.Group();
  const cinta = crearTubo(material(null), () => 0.054, {achatado: 0.16, anillos: 130, lados: 18, color: (u) => franjas(Math.abs(2 * u - 1))});
  const flecos = [0, 1].map(crearFlecos);
  grupo.add(cinta.malla, ...flecos.flatMap((f) => f.mallas));
  return {
    grupo,
    aplicar: (p) => {
      grupo.position.set(...p.base);
      girar(grupo, p.torso);
      const {alza, onda, fase} = p.cola; // aquí, alza es cuánto cuelgan las puntas
      // en el aire, una onda la recorre; posada, se dobla sobre las flores con una punta más caída que la otra
      const puntos = Array.from({length: 13}, (_, i) => {
        const s = i / 6 - 1;
        const doblez = s < 0 ? 0.12 * s * s : 0.26 * s ** 2.4;
        return V((0.33 - 0.05 * alza) * s, onda * Math.sin(fase - 4.4 * s) + alza * (0.022 * Math.sin(7 * s + 1) - doblez), onda * Math.cos(fase * 0.7 - 3 * s) + 0.05 * alza * s);
      });
      cinta.poner(puntos);
      flecos[0].poner(puntos[0], puntos[1], 0.05);
      flecos[1].poner(puntos[12], puntos[11], 0.05);
    },
  };
};

/** La semilla de Zorrito: montoncito de tierra, brote de dos hojas y una flor más alta que él. */
export const crearSemilla = (): Personaje => {
  const grupo = new THREE.Group();
  const [TIERRA, VERDE_TALLO] = ['#9a6a45', '#5fae57'];
  const tierra = material(null);
  const monton = malla(pintar(deformar(esfera(0.16, 0.085, 0.13, 40), (p) => p.multiplyScalar(1 + 0.05 * Math.sin(p.x * 60) * Math.cos(p.z * 55) + 0.04 * Math.sin(p.x * 31 + p.y * 40))), (p) => new THREE.Color(TIERRA).lerp(new THREE.Color('#c39464'), suave(0.02, 0.085, p.y))), tierra);
  const terrones = Array.from({length: 12}, (_, i) => ({o: malla(pintar(esfera(0.016 + 0.012 * random(`terron-${i}`), 0.016, 0.018, 10), TIERRA), tierra), i}));
  const tallo = crearTubo(material(VERDE_TALLO), (u) => 0.0135 + 0.012 * (1 - u), {anillos: 60, lados: 14});
  // una hoja apuntada, desde su base hacia +x
  const crearHoja = (color: string) => malla(deformar(pintar(esfera(0.5, 0.05, 0.2, 26), (p) => new THREE.Color(color).lerp(new THREE.Color('#b9e58a'), suave(0.06, 0, Math.abs(p.z)))), (p) => {
    p.x += 0.5;
    p.z *= Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * p.x)) ** 0.6 * 1.15;
    p.y += 0.2 * p.x * (1 - p.x) * 1.6 - 0.1 * p.x * p.x;
  }), material(null));
  const hojas = [0, 1, 2, 3].map((i) => crearHoja(i % 2 ? '#6fc062' : '#7ccb6b'));
  const flor = new THREE.Group();
  const petalo = pintar(deformar(esfera(0.5, 0.05, 0.27, 24), (p) => {
    p.x += 0.5;
    p.y += 0.16 * p.x * p.x;
    p.z *= 0.72 + 0.5 * suave(0.1, 0.7, p.x);
  }), (p) => new THREE.Color('#ff5f93').lerp(new THREE.Color('#ffb3cd'), suave(0.25, 0.95, p.x)));
  const rosa = material(null);
  const petalos = [0, 1].flatMap((fila) => Array.from({length: 9}, (_, i) => {
    const giro = new THREE.Group();
    const o = malla(petalo, rosa);
    giro.rotation.y = ((i + fila * 0.5) / 9) * Math.PI * 2;
    giro.add(o);
    flor.add(giro);
    return {o, fila};
  }));
  const centro = malla(pintar(deformar(esfera(0.088, 0.05, 0.088, 40), (p) => p.multiplyScalar(1 + 0.03 * Math.sin(p.x * 160) * Math.sin(p.z * 160))), (p) => new THREE.Color('#ffc53a').lerp(new THREE.Color('#ffe482'), suave(0.01, 0.05, p.y))), material(null));
  flor.add(centro);
  grupo.add(monton, ...terrones.map((t) => t.o), tallo.malla, ...hojas, flor);
  return {
    grupo,
    aplicar: ({base, giro, crece = 0, terrones: seg}) => {
      grupo.position.set(...base);
      const brote = Math.min(1.25, crece);
      const alta = Math.max(0, crece - 1);
      monton.scale.set(1, seg === undefined ? 1 : 1 - 0.45 * suave(0, 1.1, seg), 1);
      // terrones que saltan hacia atrás, uno por cada pasada de las patas
      terrones.forEach(({o, i}) => {
        const s = seg === undefined ? -1 : (seg - i * 0.105) % 1.26;
        o.visible = seg !== undefined && seg > i * 0.105 && s < 0.6;
        const [vx, vz] = [-0.5 - 0.5 * random(`tvx-${i}`), -0.35 + 0.8 * random(`tvz-${i}`)];
        o.position.set(vx * s, Math.max(0.01, 0.07 + (1.5 + random(`tvy-${i}`)) * s - 4.9 * s * s), vz * s);
      });
      const visible = crece > 0.02;
      tallo.malla.visible = flor.visible = visible;
      hojas.forEach((h, i) => (h.visible = i < 2 ? visible : alta > 0.12));
      if (!visible) return;
      const alto = 0.14 * brote + 1.16 * alta;
      const dobla = (0.05 + 0.09 * alta) * (1 + giro);
      const eje = [0, 0.33, 0.66, 1].map((u) => V(dobla * Math.sin(u * 2.6) + giro * u * alto * 0.5, 0.045 + u * alto, 0.02 * u));
      tallo.poner(eje);
      const punta = eje[3];
      // las dos primeras hojas suben con el tallo hasta media altura; las otras salen luego más abajo
      hojas.forEach((h, i) => {
        const [lado, segunda] = [i % 2 ? 1 : -1, i > 1];
        const u = segunda ? 0.27 + 0.1 * (i % 2) : 1 - 0.42 * alta - 0.07 * (i % 2) * alta;
        const largo = segunda ? 0.36 * suave(0.12, 0.6, alta) : 0.13 * brote + 0.155 * alta;
        const k = Math.min(2.999, u * 3);
        h.position.copy(eje[Math.floor(k)]).lerp(eje[Math.floor(k) + 1], k % 1);
        h.scale.setScalar(Math.max(0.001, largo));
        h.rotation.set(0, lado > 0 ? -0.35 : Math.PI + 0.35, 0.5 - 0.25 * alta + giro * 2 * lado, 'YXZ');
      });
      flor.visible = alta > 0.03;
      const abre = suave(0.35, 0.95, alta);
      flor.position.copy(punta);
      flor.rotation.set(0.95, 0.1 + giro, -0.08 + giro, 'YXZ'); // mira a cámara, un poco hacia arriba
      flor.scale.setScalar(0.35 * suave(0, 0.3, alta) + 0.75 * suave(0.2, 1, alta) + 0.2 * Math.max(0, alta - 1));
      petalos.forEach(({o, fila}) => {
        o.position.set(0.045, fila * 0.012, 0);
        o.scale.setScalar(0.27 - 0.03 * fila);
        o.rotation.z = 1.35 - (1.2 - 0.22 * fila) * abre; // capullo cerrado que se abre
      });
    },
  };
};

export const reparto: Record<DelBosque, () => Personaje> = {Zorrito: crearZorrito, Lumi: crearLumi, Bufanda: crearBufanda, Semilla: crearSemilla};
