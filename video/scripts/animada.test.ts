// Modo animada: actuación (poses), cámaras y reglas del guion. Sin red ni GPU. Ejecutar: npm test
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {camaraDe, camaraContraluz} from '../src/animada/camaras.ts';
import {cortesTomas, decorados, type Accion, type LugarSilueta, type Toma} from '../src/animada/guion.ts';
import {enPuente, ESCALON, marcas, MUELLE, ola, pisoDe, suelo, type Marca} from '../src/animada/mapa.ts';
import {bocaDe, marchaDe, palmadasDe, posarToma, type Pose} from '../src/animada/poses.ts';
import {CUBIERTA, CUBIERTA_BARCO, enFlota, posarContraluz, RAYOS} from '../src/animada/posesMar.ts';
import {marchaZenon, pisadasZenon} from '../src/animada/posesTierra.ts';
import {fondoDe, sonidosDe, truenosDe} from '../src/animada/sonidos.ts';
import {planificar} from './plan.ts';
import {validarGuion} from './validar.ts';

const zorrito = (a: Partial<Accion>): Toma => ({plano: 'medio', enfoca: 'Zorrito', acciones: [{quien: 'Zorrito', hace: 'quieto', en: 'entradaPuente', ...a}]});
const numeros = (x: unknown): number[] => (typeof x === 'number' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(numeros) : []);
/** Pie en el mundo: posición del cuerpo más el pie girado con él. */
const pieEn = (p: Pose, i: 0 | 1) => {
  const [x, y, z] = p.pies[i];
  const [c, s] = [Math.cos(p.giro), Math.sin(p.giro)];
  return [p.base[0] + x * c + z * s, p.base[1] + y, p.base[2] - x * s + z * c];
};

const acompanado: Toma = {plano: 'general', enfoca: 'todos', acciones: [{quien: 'Zorrito', hace: 'caminar', en: 'mitadPuente', hasta: 'flores'}, {quien: 'Lumi', hace: 'acompanar', en: 'sobrePuente', hasta: 'juntoAFlores', mira: 'Zorrito'}]};

test('poses: finitas y deterministas en todas las acciones', () => {
  const tomas: Toma[] = [
    zorrito({}),
    zorrito({hace: 'caminar', en: 'sendero', hasta: 'entradaPuente'}),
    zorrito({hace: 'asustarse'}),
    zorrito({hace: 'animarse', hasta: 'puente'}),
    zorrito({hace: 'animarse'}),
    zorrito({hace: 'respirar'}),
    zorrito({hace: 'alegrarse'}),
    {plano: 'general', enfoca: ['Zorrito', 'Bufanda'], acciones: [{quien: 'Zorrito', hace: 'alcanzar', en: 'entradaPuente', mira: 'Bufanda'}, {quien: 'Bufanda', hace: 'volar', en: 'cuello', hasta: 'entreFlores'}]},
    acompanado,
    {plano: 'medio', enfoca: 'todos', acciones: [{quien: 'Lumi', hace: 'volar', en: 'cielo', hasta: 'juntoAlPuente', mira: 'Zorrito'}, {quien: 'Zorrito', hace: 'hablar', en: 'entradaPuente', mira: 'Lumi', sigue: true}]},
  ];
  for (const toma of tomas) {
    for (let t = 0; t < 6; t += 1 / 15) {
      const poses = posarToma(toma, t, 0.5);
      assert.ok(numeros(poses).every(Number.isFinite), `${toma.acciones[0].hace} en ${t.toFixed(2)} s`);
      assert.deepEqual(posarToma(toma, t, 0.5), poses);
    }
  }
});

test('caminar: el pie apoyado no resbala ni se separa del suelo, y acaba en la marca', () => {
  for (const [hace, en, hasta] of [['caminar', 'sendero', 'entradaPuente'], ['animarse', 'entradaPuente', 'puente'], ['caminar', 'puente', 'flores']] as [Accion['hace'], Marca, Marca][]) {
    const toma = zorrito({hace, en, hasta});
    let antes = posarToma(toma, 0).Zorrito!;
    // centésimas: los pasos duran centésimas enteras, así ningún intervalo mezcla el final de uno y el inicio del otro
    for (let i = 1; i < 800; i++) {
      const t = i / 100;
      const p = posarToma(toma, t).Zorrito!;
      const quietos = ([0, 1] as const).filter((i) => Math.hypot(...pieEn(p, i).map((v, k) => v - pieEn(antes, i)[k])) < 1e-9);
      assert.ok(quietos.length >= 1, `${en} → ${hasta}: los dos pies se mueven a la vez en ${t.toFixed(3)} s`);
      for (const pie of quietos) {
        const [x, y, z] = pieEn(p, pie);
        assert.ok(Math.abs(y - suelo(x, z)) < 1e-6, `${en} → ${hasta}: pie apoyado fuera del suelo en ${t.toFixed(3)} s`);
      }
      assert.ok(Math.hypot(...p.base.map((v, k) => v - antes.base[k])) < 0.03, 'el cuerpo no da saltos');
      antes = p;
    }
    assert.ok(Math.hypot(antes.base[0] - marcas[hasta].x, antes.base[2] - marcas[hasta].z) < 1e-6);
  }
});

test('aCompas: un paso por palabra, que cae al acabar de decirla', () => {
  const palabras = [0.42, 1, 1.64]; // «Uno… dos… tres…»
  const {pisadas} = marchaDe({quien: 'Zorrito', hace: 'caminar', en: 'entradaPuente', hasta: 'puente', aCompas: true}, 0, palabras);
  assert.equal(pisadas.length, 3);
  pisadas.forEach((p, i) => assert.equal(p.t, palabras[i]));
});

test('sonidos: cada paso suena cuando un pie toca el suelo, y a madera solo en el puente', () => {
  const casos: [Toma, number[], number][] = [
    [zorrito({hace: 'caminar', en: 'sendero', hasta: 'entradaPuente'}), [], 9],
    [zorrito({hace: 'caminar', en: 'entradaPuente', hasta: 'puente', aCompas: true}), [0.42, 1, 1.64], 3],
    [zorrito({hace: 'animarse', en: 'entradaPuente', hasta: 'puente'}), [], 3],
    [acompanado, [], 6],
  ];
  for (const [toma, palabras, cuantos] of casos) {
    const pasos = sonidosDe(toma, 20, palabras).filter((g) => g.sonido.startsWith('paso'));
    assert.equal(pasos.length, cuantos);
    for (const {t, sonido} of pasos) {
      const alturas = (s: number) => ([0, 1] as const).map((i) => pieEn(posarToma(toma, s, 0, palabras).Zorrito!, i));
      const en = alturas(t + 1e-6);
      const pie = alturas(t - 0.03).findIndex(([x, y, z]) => y > suelo(x, z) + 0.005);
      assert.ok(pie >= 0, `${sonido} en ${t.toFixed(2)} s: ningún pie venía por el aire`);
      assert.ok(en.every(([x, y, z]) => Math.abs(y - suelo(x, z)) < 1e-3), `${sonido} en ${t.toFixed(2)} s: el pie aún no ha llegado`);
      assert.equal(sonido, enPuente(en[pie][0], en[pie][2]) ? 'pasoMadera' : 'pasoHierba');
    }
  }
});

test('sonidos: dentro de la toma, sin repetir el arranque con "sigue", y el arroyo más fuerte junto al agua', () => {
  const vuelo: Toma = {plano: 'medio', enfoca: 'Lumi', acciones: [{quien: 'Lumi', hace: 'volar', en: 'cielo', hasta: 'juntoAlPuente'}]};
  assert.deepEqual(sonidosDe(vuelo, 5).map((g) => g.sonido), ['aleteo', 'destello']);
  assert.deepEqual(sonidosDe(vuelo, 1).map((g) => [g.sonido, g.dura]), [['aleteo', 1]]); // se corta antes de que llegue
  assert.deepEqual(sonidosDe(zorrito({hace: 'asustarse'}), 3).map((g) => g.sonido), ['salto']);
  assert.deepEqual(sonidosDe(zorrito({hace: 'asustarse', sigue: true}), 3), []);
  assert.ok(fondoDe({...zorrito({}), enfoca: 'arroyo'}).nivel > 2 * fondoDe(zorrito({})).nivel);
});

test('acompanar: Lumi sale y llega a sus marcas al paso de Zorrito, sin saltos', () => {
  let antes = posarToma(acompanado, 0).Lumi!.base;
  assert.ok(Math.hypot(antes[0] - marcas.sobrePuente.x, antes[2] - marcas.sobrePuente.z) < 0.05);
  for (let t = 1 / 30; t < 4; t += 1 / 30) {
    const {base} = posarToma(acompanado, t).Lumi!;
    assert.ok(Math.hypot(...base.map((v, k) => v - antes[k])) < 0.06, `salto en ${t.toFixed(2)} s`);
    antes = base;
  }
  assert.ok(Math.hypot(antes[0] - marcas.juntoAFlores.x, antes[2] - marcas.juntoAFlores.z) < 0.05);
});

test('bufanda: si está en la toma, Zorrito no la lleva puesta', () => {
  assert.equal(posarToma(zorrito({}), 0).Zorrito!.bufanda, true);
  assert.equal(posarToma({...zorrito({}), acciones: [...zorrito({}).acciones, {quien: 'Bufanda', hace: 'quieto', en: 'entreFlores'}]}, 0).Zorrito!.bufanda, false);
});

test('bocaDe: se mueve con las palabras y se cierra en los silencios', () => {
  const palabra = (text: string, startMs: number, endMs: number) => ({text, startMs, endMs, timestampMs: null, confidence: null});
  const s = [palabra('Da', 100, 300), palabra(' pasito,', 500, 900)];
  assert.equal(bocaDe(s, 50), 0);
  assert.equal(bocaDe(s, 400), 0);
  assert.ok(bocaDe(s, 200) > 0.9);
  assert.ok(bocaDe(s, 500) < 0.3);
});

test('cámara: avanza siempre y, con todos, cabe cada personaje a lo ancho', () => {
  const toma: Toma = {plano: 'medio', enfoca: 'todos', acciones: [{quien: 'Zorrito', hace: 'quieto', en: 'entradaPuente'}, {quien: 'Lumi', hace: 'quieto', en: 'juntoAlPuente'}]};
  const lejos = (u: number) => {
    const {posicion: p, mira: m} = camaraDe(toma, u, 0, 9 / 16);
    return Math.hypot(p[0] - m[0], p[2] - m[2]);
  };
  assert.ok(lejos(1) < lejos(0.5) && lejos(0.5) < lejos(0));
  const {fov} = camaraDe(toma, 1, 0, 9 / 16);
  const ancho = 2 * lejos(1) * Math.tan((fov * Math.PI) / 360) * (9 / 16);
  assert.ok(ancho > marcas.juntoAlPuente.x - marcas.entradaPuente.x + 0.5);
});

const guion = (cambios: object = {}, escena: object = {}) => ({
  formato: 'historia',
  idioma: 'es',
  canal: 'lumi',
  id: 'animada-test',
  animacion: 'animada',
  musica: '.',
  escenas: [{texto: 'Zorrito quería cruzar el puente de troncos, pero el arroyo sonaba muy fuerte aquella mañana.', tomas: [zorrito({hace: 'caminar', en: 'sendero', hasta: 'entradaPuente'}), {...zorrito({hace: 'asustarse'}), desde: 'el arroyo'}], ...escena}],
  ...cambios,
});
const errores = (datos: unknown) => validarGuion(datos, {dirPublic: '.', env: {}}).problemas.filter((p) => p.nivel === 'error' && p.campo !== 'musica');

test('guion animada: válido sin claves de imágenes, con 0 imágenes y 0 USD', () => {
  assert.deepEqual(errores(guion()), []);
  const plan = planificar('.', validarGuion(guion(), {dirPublic: '.', env: {}}).guion!);
  assert.deepEqual(plan.imagenes, [{orientacion: 'vertical', total: 0, nuevas: 0, enCache: 0}]);
  assert.equal(plan.costeImagenes, 0);
});

test('guion animada: errores antes de renderizar', () => {
  const campos = (datos: unknown) => errores(datos).map((p) => p.campo);
  assert.deepEqual(campos(guion({}, {tomas: undefined, prompt: 'a fox'})).slice(0, 1), ['escenas.0']); // sin tomas
  assert.deepEqual(campos(guion({}, {prompt: undefined, imagen: 'x.jpg'})).includes('escenas.0'), true); // tomas e imagen a la vez
  assert.deepEqual(campos(guion({animacion: 'parallax'})), ['escenas.0.tomas']); // tomas en otro modo
  assert.deepEqual(campos(guion({}, {tomas: [zorrito({}), {...zorrito({}), desde: 'el dragón'}]})), ['escenas.0.tomas.1.desde']); // no está en el texto
  assert.equal(validarGuion(guion({}, {tomas: [zorrito({}), zorrito({})]}), {dirPublic: '.'}).guion, null); // segunda toma sin desde
  assert.equal(validarGuion(guion({}, {tomas: [zorrito({hace: 'volar', hasta: 'puente'})]}), {dirPublic: '.'}).guion, null); // Zorrito no vuela
  assert.equal(validarGuion(guion({}, {tomas: [{...zorrito({}), enfoca: 'Bufanda', acciones: [{quien: 'Bufanda', hace: 'hablar', en: 'entreFlores'}]}]}), {dirPublic: '.'}).guion, null); // la bufanda no habla
  assert.equal(validarGuion(guion({}, {tomas: [{...acompanado, acciones: [{...acompanado.acciones[0], hace: 'quieto', hasta: undefined}, acompanado.acciones[1]]}]}), {dirPublic: '.'}).guion, null); // acompanar a quien no camina
  assert.deepEqual(errores(guion({}, {tomas: [acompanado]})), []);
  assert.equal(validarGuion(guion({}, {tomas: [zorrito({hace: 'caminar'})]}), {dirPublic: '.'}).guion, null); // caminar sin destino
  assert.equal(validarGuion(guion({}, {tomas: [{...zorrito({}), enfoca: 'Lumi'}]}), {dirPublic: '.'}).guion, null); // enfoca a quien no está
});

test('reel animado: por defecto, sin imágenes ni claves; las tomas se reparten el tiempo a partes iguales', () => {
  const reel = (item: object, cambios: object = {}) => ({formato: 'reel', idioma: 'es', prefijo: 'x', musica: '.', items: [{texto: 'Hola.', ...item}], ...cambios});
  const dos = reel({tomas: [zorrito({}), zorrito({hace: 'asustarse'})]});
  assert.deepEqual(errores(dos), []);
  const plan = planificar('.', validarGuion(dos, {dirPublic: '.', env: {}}).guion!);
  assert.deepEqual([plan.imagenes[0].total, plan.costeImagenes], [0, 0]);
  assert.deepEqual(cortesTomas([zorrito({}), zorrito({}), zorrito({})], [], 30, 300), [0, 100, 200, 300]);
  const campos = (datos: unknown) => errores(datos).map((p) => p.campo);
  assert.deepEqual(campos(reel({prompts: ['a fox']})), ['items.0']); // imágenes sin pedir parallax
  assert.deepEqual(campos(reel({tomas: [zorrito({})], prompts: ['a fox']})), ['items.0']); // las dos cosas
  assert.ok(campos(reel({tomas: [zorrito({})]}, {animacion: 'parallax'})).includes('items.0.tomas'));
  assert.equal(validarGuion(reel({tomas: [zorrito({}), {...zorrito({}), desde: 'Hola'}]}), {dirPublic: '.'}).guion, null); // sin voz no hay `desde`
  assert.equal(validarGuion(reel({}), {dirPublic: '.'}).guion, null); // ni tomas ni imágenes
});

test('resumen animado: por defecto, con portada y tarjetas sin tomas', () => {
  const {escenas} = guion();
  const resumen = (escena: object) => ({formato: 'resumen', idioma: 'es', id: 'x', musica: '.', libro: {titulo: 'a', autor: 'b', intro: 'c'}, capitulos: [{titulo: 'd', escenas: [escena]}]});
  assert.deepEqual(errores(resumen(escenas[0])), []);
  const plan = planificar('.', validarGuion(resumen(escenas[0]), {dirPublic: '.', env: {}}).guion!);
  assert.deepEqual([plan.escenas, plan.imagenes[0].total], [3, 0]);
  assert.deepEqual(errores(resumen({texto: escenas[0].texto, prompt: 'a fox'})).map((p) => p.campo), ['capitulos.0.escenas.0', '']); // y sin proveedor
});

// --- el mar -------------------------------------------------------------------------------------------------------------

const enMar = (lugar: Toma['lugar'], ...acciones: Accion[]): Toma => ({lugar, plano: 'medio', enfoca: acciones[acciones.length - 1].quien, acciones});
const naufrago = enMar('tormenta', {quien: 'Zenon', hace: 'aferrarse', en: 'altaMar'});
const barco = enMar('tormenta', {quien: 'Barco', hace: 'flotar', en: 'altaMar'});
const travesia = enMar('amanecer', {quien: 'Barca', hace: 'navegar', en: 'altaMar', hasta: 'haciaElSol'}, {quien: 'Zenon', hace: 'contemplar', en: 'altaMar'});
const restos = enMar('gris', {quien: 'Restos', hace: 'flotar', en: 'altaMar'});

test('mar: poses finitas y deterministas, todo sigue la altura de las olas y nada da saltos', () => {
  for (const toma of [naufrago, barco, travesia, restos]) {
    let antes: number[] | undefined;
    for (let t = 0; t < 8; t += 1 / 30) {
      const poses = posarContraluz(toma, t, t);
      assert.deepEqual(poses, posarContraluz(toma, t, t));
      const valores = numeros(poses);
      assert.ok(valores.every(Number.isFinite));
      // la propia ola del temporal sube o baja hasta 0,24 m por fotograma
      antes?.forEach((v, i) => assert.ok(Math.abs(v - valores[i]) < 0.3, `salto de ${(valores[i] - v).toFixed(2)} en ${t.toFixed(2)} s`));
      antes = valores;
    }
  }
  for (let t = 0; t < 8; t += 0.25) {
    // un casco de 14 m no sube con un solo punto: su línea de flotación queda entre lo más bajo y lo más alto del agua que pisa
    const {base: [x, y, z], giro: [, rumbo]} = posarContraluz(barco, t, t).Barco!;
    const bajo = [-6, -3, 0, 3, 6].flatMap((l) => [-2.3, 2.3].map((a) => ola(x + l * Math.sin(rumbo) + a * Math.cos(rumbo), z + l * Math.cos(rumbo) - a * Math.sin(rumbo), t, 1)));
    assert.ok(y + 0.3 > Math.min(...bajo) && y + 0.3 < Math.max(...bajo));
    const {tabla, base} = posarContraluz(naufrago, t, t).Zenon!;
    const agua = ola(tabla!.base[0], tabla!.base[2], t, 1);
    assert.ok(tabla!.base[1] >= agua && tabla!.base[1] < agua + 0.15, 'la tabla flota: ni hundida ni en el aire');
    assert.deepEqual(base, enFlota(tabla!, [0, 0, -0.3]));
    const {Barca, Zenon} = posarContraluz(travesia, t, t);
    assert.deepEqual(Zenon!.base, enFlota(Barca!, CUBIERTA)); // los pies no se despegan de la barca
  }
});

test('mar: la barca llega hacia el sol sin pasarse y la cámara nunca se mete bajo el agua', () => {
  const [salida, final] = [posarContraluz(travesia, 0, 0).Barca!.base, posarContraluz(travesia, 60, 60).Barca!.base];
  assert.deepEqual([salida[0], salida[2]], [marcas.altaMar.x, marcas.altaMar.z]);
  assert.ok(Math.hypot(final[0] - marcas.haciaElSol.x, final[2] - marcas.haciaElSol.z) < 1e-9);
  for (const toma of [naufrago, barco, travesia, restos]) {
    for (const plano of ['general', 'medio', 'aereo'] as const) {
      for (let t = 0; t < 10; t += 0.2) {
        const {posicion: [x, y, z]} = camaraContraluz({...toma, plano}, t / 10, t, t, 9 / 16);
        assert.ok(y > ola(x, z, t, toma.lugar === 'tormenta' ? 1 : 0.1) + 0.3, `${toma.enfoca} ${plano} en ${t.toFixed(1)} s`);
      }
    }
  }
});

test('mar: cada trueno suena después de su rayo y calla al acabar la tormenta', () => {
  const truenos = truenosDe(0, 3);
  assert.equal(truenos.length, RAYOS.filter((r) => r < 2.3).length);
  truenos.forEach((g, i) => {
    assert.ok(g.t > RAYOS[i] && g.t < RAYOS[i] + 0.6);
    assert.equal(g.t + g.dura!, 3);
  });
  assert.deepEqual([naufrago, travesia, restos].map((t) => fondoDe(t).sonido), ['temporal', 'calma', 'calma']);
});

test('mar: cada personaje solo en su lugar y con lo que sabe hacer', () => {
  const con = (toma: unknown) => errores(guion({canal: 'entrelineas'}, {tomas: [toma]}));
  assert.deepEqual([naufrago, barco, travesia, restos].flatMap(con), []);
  assert.ok(con({...naufrago, lugar: undefined}).length > 0, 'Zenón en el bosque');
  assert.ok(con({...zorrito({}), lugar: 'tormenta'}).length > 0, 'Zorrito en el mar');
  assert.ok(con(enMar('tormenta', {quien: 'Barco', hace: 'hablar', en: 'altaMar'})).length > 0, 'un barco que habla');
});

// --- Entre Líneas en tierra ------------------------------------------------------------------------------------------
const zenon = (lugar: LugarSilueta, a: Omit<Accion, 'quien'>, plano: Toma['plano'] = 'general', ...mas: Accion[]): Toma => ({lugar, plano, enfoca: 'Zenon', acciones: [{quien: 'Zenon', ...a}, ...mas]});
const camino = zenon('camino', {hace: 'caminar', en: 'pieCuesta', hasta: 'cuesta', sigue: true});
const alba = zenon('caminoAlba', {hace: 'caminar', en: 'pieCuesta', hasta: 'cuesta', sigue: true});
const entra = zenon('libreria', {hace: 'caminar', en: 'umbral', hasta: 'entrada'});
const lee = zenon('libreria', {hace: 'leer', en: 'mesa'}, 'medio');
const despierta = zenon('libreria', {hace: 'despertar', en: 'mesa'}, 'primerPlano');
const abatido = zenon('porticoFrio', {hace: 'abatirse', en: 'escalon'});
const ensena = zenon('portico', {hace: 'hablar', en: 'columnata'}, 'general', {quien: 'Jovenes', hace: 'escuchar', en: 'plaza'});
const muelle = zenon('puerto', {hace: 'sentarse', en: 'muelle'}, 'medio');
const vuelto = zenon('puerto', {hace: 'volverse', en: 'muelle'}, 'primerPlano');
const espera: Toma = {lugar: 'puerto', plano: 'general', enfoca: 'Barca', acciones: [{quien: 'Barca', hace: 'flotar', en: 'amarre'}, {quien: 'Zenon', hace: 'contemplar', en: 'bordeMuelle'}]};
const mercader = zenon('dia', {hace: 'contemplar', en: 'altaMar'}, 'medio', {quien: 'Barco', hace: 'flotar', en: 'altaMar'});
// la caverna y la plaza de Diógenes
const de = (quien: Accion['quien'], lugar: LugarSilueta, plano: Toma['plano'], a: Omit<Accion, 'quien'>, ...mas: Accion[]): Toma => ({lugar, plano, enfoca: quien, acciones: [{quien, ...a}, ...mas]});
const [desfile, presos]: Accion[] = [{quien: 'Sombras', hace: 'pasar', en: 'pared'}, {quien: 'Prisioneros', hace: 'sentarse', en: 'fila'}];
const seSuelta = de('Liberado', 'caverna', 'general', {hace: 'levantarse', en: 'fila'}, presos, desfile);
const sube = de('Liberado', 'salida', 'general', {hace: 'caminar', en: 'subida', hasta: 'boca', sigue: true});
const vuelve = de('Liberado', 'salida', 'medio', {hace: 'caminar', en: 'boca', hasta: 'subida', sigue: true});
const deslumbrado = de('Liberado', 'caminoAlba', 'medio', {hace: 'deslumbrarse', en: 'pieCuesta'});
const rien = de('Prisioneros', 'caverna', 'medio', {hace: 'reir', en: 'fila'}, {quien: 'Liberado', hace: 'hablar', en: 'frente'});
const duda = de('Liberado', 'salida', 'aereo', {hace: 'sentarse', en: 'entreDos'}, desfile);
const [diogenes, tinaja]: Accion[] = [{quien: 'Diogenes', hace: 'sentarse', en: 'juntoATinaja'}, {quien: 'Tinaja', hace: 'quieto', en: 'tinaja'}];
const llega = de('Alejandro', 'plaza', 'general', {hace: 'caminar', en: 'llegada', hasta: 'anteTinaja', sigue: true}, diogenes, tinaja);
const tapa = de('Alejandro', 'plaza', 'medio', {hace: 'contemplar', en: 'anteTinaja', mira: 'Diogenes'}, {...diogenes, hace: 'hablar'}, tinaja);
const seAparta = de('Alejandro', 'plaza', 'aereo', {hace: 'caminar', en: 'anteTinaja', hasta: 'aparte'}, diogenes, tinaja);
const seVuelve = de('Diogenes', 'plaza', 'primerPlano', {hace: 'volverse', en: 'juntoATinaja'}, tinaja);
const enTierra = [camino, alba, entra, lee, despierta, abatido, ensena, muelle, vuelto, espera, mercader, seSuelta, sube, vuelve, deslumbrado, rien, duda, llega, tapa, seAparta, seVuelve];

test('tierra: poses finitas y deterministas, sin saltos, y la cámara por encima del suelo', () => {
  for (const toma of enTierra) {
    const suelos = pisoDe[decorados[toma.lugar!] as keyof typeof pisoDe];
    let antes: number[] | undefined;
    for (let t = 0; t < 5; t += 1 / 30) {
      const poses = posarContraluz(toma, t, t);
      assert.deepEqual(poses, posarContraluz(toma, t, t));
      const valores = numeros(poses);
      assert.ok(valores.every(Number.isFinite), `${toma.acciones[0].hace} en ${t.toFixed(2)} s`);
      antes?.forEach((v, i) => assert.ok(Math.abs(v - valores[i]) < 0.12, `${toma.lugar} ${toma.acciones[0].hace}: salto de ${(valores[i] - v).toFixed(2)} en ${t.toFixed(2)} s`));
      antes = valores;
      const {posicion: [x, y, z]} = camaraContraluz(toma, t / 5, t, t, 9 / 16);
      if (suelos) assert.ok(y > suelos(x, z) + 0.3, `${toma.lugar} ${toma.plano}: cámara a ${(y - suelos(x, z)).toFixed(2)} m del suelo`);
    }
  }
});

test('tierra: los pies no resbalan ni se hunden al andar, y cada paso suena al pisar', () => {
  for (const toma of [camino, alba, entra, sube, vuelve, llega, seAparta]) {
    const a = toma.acciones[0];
    const lugar = toma.lugar as LugarSilueta;
    const piso = pisoDe[decorados[lugar] as keyof typeof pisoDe];
    /** Pies en el mundo tal como se dibujan: los de la pose, girados con el cuerpo. */
    const pies = (t: number) => {
      const {base, giro: [, g], cuerpo} = posarContraluz(toma, t, t)[a.quien as 'Zenon']!;
      return cuerpo!.pies.map(([x, y, z]) => [base[0] + x * Math.cos(g) + z * Math.sin(g), base[1] + y, base[2] - x * Math.sin(g) + z * Math.cos(g)]);
    };
    for (let t = 0; t < 4; t += 1 / 60) {
      const [p, q] = [pies(t), pies(t + 1 / 60)];
      const alturas = p.map(([x, y, z]) => y - piso(x, z));
      assert.ok(Math.min(...alturas) > -0.02, `${lugar}: pie hundido ${Math.min(...alturas).toFixed(3)} en ${t.toFixed(2)} s`);
      if (pisadasZenon(a, lugar).some((s) => s.t > t && s.t <= t + 1 / 60)) continue; // justo ahí cambia el pie que apoya
      assert.ok(p.some((o, i) => Math.hypot(...o.map((v, k) => v - q[i][k])) < 1e-6), `${lugar}: los dos pies se mueven en ${t.toFixed(2)} s`);
    }
    const pisadas = pisadasZenon(a, lugar).filter(({t}) => t > 0.05 && t < 3);
    assert.ok(pisadas.length >= 2);
    for (const {t, punto} of pisadas) {
      assert.ok(pies(t + 1e-6).some((p) => Math.hypot(...p.map((v, k) => v - punto[k])) < 1e-3), `${lugar}: el paso de ${t.toFixed(2)} s no cae donde suena`);
    }
    assert.deepEqual(sonidosDe(toma, 3).map((g) => [g.sonido, g.t]), pisadasZenon(a, lugar).filter(({t}) => t >= 0 && t < 3).map(({t}) => ['pasoTierra', t]));
    assert.ok(marchaZenon(a, 0, lugar).fase >= 0);
  }
});

test('tierra: sentado apoya en el escalón o en el muelle, y de pie en la cubierta', () => {
  const s = posarContraluz(abatido, 1, 1).Zenon!;
  assert.equal(s.base[1], ESCALON.alto * 2);
  assert.ok(s.cuerpo!.sentado && s.cuerpo!.pelvis[1] < 0.2);
  assert.deepEqual(s.cuerpo!.pies.map((p) => p[1]), [-ESCALON.alto, -ESCALON.alto]); // en el escalón de abajo
  assert.equal(posarContraluz(muelle, 1, 1).Zenon!.base[1], MUELLE);
  const {Barco, Zenon} = posarContraluz(mercader, 1, 1);
  assert.deepEqual(Zenon!.base, enFlota(Barco!, CUBIERTA_BARCO));
});

test('tierra: cada lugar tiene su fondo y nadie usa una marca de otro', () => {
  assert.deepEqual(enTierra.map((t) => fondoDe(t).sonido), ['brisa', 'alba', 'brisa', 'brisa', 'brisa', 'brisa', 'brisa', 'puerto', 'puerto', 'puerto', 'calma', 'cueva', 'cueva', 'cueva', 'alba', 'cueva', 'cueva', 'alba', 'alba', 'alba', 'alba']);
  assert.ok(fondoDe(lee).nivel < 0.2, 'la librería, casi en silencio');
  const con = (toma: unknown) => errores(guion({canal: 'entrelineas'}, {tomas: [toma]}));
  assert.deepEqual(enTierra.flatMap(con), []);
  assert.ok(con(zenon('camino', {hace: 'leer', en: 'mesa'})).length > 0, 'leer en el camino, en una marca de la librería');
  assert.ok(con({...ensena, lugar: 'puerto'}).length > 0, 'los jóvenes en el puerto');
  assert.ok(con({...tapa, lugar: 'caverna'}).length > 0, 'Alejandro en la caverna');
  assert.ok(con(de('Prisioneros', 'caverna', 'general', {hace: 'caminar', en: 'fila', hasta: 'boca'})).length > 0, 'los presos, encadenados, no andan');
});

test('caverna: al soltarse no mueve los pies, la cadena suena y cae, y la de los demás no', () => {
  const en = (t: number) => posarContraluz(seSuelta, t, t);
  assert.deepEqual([0, 3].map((t) => en(t).Liberado!.suelta), [0, 1]);
  assert.deepEqual(en(0).Liberado!.cuerpo!.pies, en(3).Liberado!.cuerpo!.pies);
  assert.ok(en(3).Liberado!.cuerpo!.pelvis[1] > 0.9 && en(0).Liberado!.cuerpo!.pelvis[1] < 0.2);
  assert.ok(en(3).Prisioneros!.gente!.every((p) => p.suelta === 0));
  assert.deepEqual(sonidosDe(seSuelta, 3).map((g) => g.sonido), ['cadena']);
});

test('plaza: Alejandro le tapa el sol a Diógenes hasta que se aparta', () => {
  const sombra = (toma: Toma, t: number) => posarContraluz(toma, t, t).Diogenes!.enSombra;
  assert.equal(sombra(tapa, 1), 1);
  assert.equal(sombra(seAparta, 0), 1);
  assert.equal(sombra(seAparta, 5), 0);
});

// --- la semilla de Lumi ----------------------------------------------------------------------------------------------
const conSemilla = (hace: Accion['hace'], semilla: Accion['hace'] = 'quieto', mas: Partial<Accion> = {}, toma: Partial<Toma> = {}): Toma => ({
  plano: 'medio', enfoca: 'Semilla', acciones: [{quien: 'Zorrito', hace, en: 'juntoASemilla', ...mas}, {quien: 'Semilla', hace: semilla, en: 'semilla'}], ...toma,
});

test('semilla: gestos deterministas y sin saltos, y los pies en la tierra', () => {
  for (const toma of [conSemilla('plantar'), conSemilla('escarbar', 'removerse'), conSemilla('esperar', 'brotar'), conSemilla('preguntar'), conSemilla('dormir', 'quieto', {}, {lugar: 'bosqueNoche'}), conSemilla('alegrarse', 'florecer')]) {
    const {hace} = toma.acciones[0];
    let antes: number[] | undefined;
    for (let t = 0; t < 5; t += 1 / 30) {
      const poses = posarToma(toma, t, 0.5);
      assert.deepEqual(posarToma(toma, t, 0.5), poses);
      const {parpadeo, ...cara} = poses.Zorrito!.cara; // el parpadeo sí es de golpe
      const valores = numeros([poses.Zorrito!.base, poses.Zorrito!.manos, poses.Zorrito!.torso, poses.Zorrito!.cabeza, poses.Zorrito!.cadera, cara]);
      assert.ok([...valores, parpadeo].every(Number.isFinite));
      antes?.forEach((v, i) => assert.ok(Math.abs(v - valores[i]) < 0.13, `${hace}: salto de ${(valores[i] - v).toFixed(2)} en ${t.toFixed(2)} s`));
      antes = valores;
      if (hace !== 'alegrarse') ([0, 1] as const).forEach((i) => { const [x, y, z] = pieEn(poses.Zorrito!, i); assert.ok(y > suelo(x, z) - 0.02, `${hace}: pie hundido`); });
    }
  }
});

test('semilla: cada palmada suena cuando las patas llegan abajo, y a compás cae con cada palabra', () => {
  const palabras = [0.4, 1.1, 1.9];
  for (const [toma, dichas] of [[conSemilla('plantar'), []], [conSemilla('plantar', 'quieto', {aCompas: true}), palabras]] as [Toma, number[]][]) {
    const pata = (t: number) => posarToma(toma, t, 0, dichas).Zorrito!.manos[0][1];
    const golpes = sonidosDe(toma, 4, dichas).filter((g) => g.sonido === 'palmada');
    assert.deepEqual(golpes.map((g) => g.t), palmadasDe(toma.acciones[0], dichas).filter((t) => t < 4));
    if (dichas.length) assert.deepEqual(golpes.map((g) => g.t), palabras);
    for (const {t} of golpes) assert.ok(pata(t) < pata(t - 0.06) - 0.02 && pata(t) <= pata(t + 0.02) + 1e-9, `palmada de ${t.toFixed(2)} s: la pata no está abajo`);
  }
});

test('semilla: brota de golpe, la flor solo crece hasta pasar a Zorrito, y con "sigue" ya está abierta', () => {
  const crece = (toma: Toma, t: number) => posarToma(toma, t).Semilla!.crece!;
  assert.equal(crece(conSemilla('esperar'), 2), 0);
  assert.equal(crece(conSemilla('esperar', 'brotar'), 0), 0);
  assert.ok(crece(conSemilla('esperar', 'brotar'), 0.5) > 0.8);
  assert.deepEqual(sonidosDe(conSemilla('esperar', 'brotar'), 2).map((g) => g.sonido), ['brote']);
  const flor = conSemilla('alegrarse', 'florecer');
  for (let t = 0; t < 1.9; t += 1 / 30) assert.ok(crece(flor, t + 1 / 30) >= crece(flor, t) - 1e-9, `la flor encoge en ${t.toFixed(2)} s`);
  assert.ok(Math.abs(crece(flor, 4) - 2) < 0.01);
  const abierta = {...flor, acciones: flor.acciones.map((a) => ({...a, sigue: true}))};
  assert.ok(Math.abs(crece(abierta, 0) - 2) < 0.05);
  assert.ok(!sonidosDe(abierta, 2).some((g) => g.sonido === 'destello'));
});

test('semilla: de noche suenan los grillos y es el mismo bosque; en silueta no vale', () => {
  const noche = conSemilla('dormir', 'quieto', {}, {lugar: 'bosqueNoche'});
  assert.equal(fondoDe(noche).sonido, 'noche');
  assert.deepEqual(errores(guion({}, {tomas: [noche]})), []);
  assert.ok(errores(guion({}, {tomas: [{...noche, lugar: 'plaza'}]})).length > 0, 'Zorrito en la plaza');
  assert.ok(errores(guion({}, {tomas: [conSemilla('esperar', 'hablar')]})).length > 0, 'una semilla que habla');
});
