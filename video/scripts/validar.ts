// Validaciones del guion antes de gastar nada: las mismas en la terminal (render.ts) y en la app.
// Cada problema dice en qué campo está (ruta tipo "capitulos.1.escenas.0.prompt") para marcarlo en la interfaz.
import fs from 'node:fs';
import path from 'node:path';
import {estilo} from '../src/estilo.ts';
import {esquemaGuion, type Guion} from '../src/esquema.ts';
import {indicesDe, palabrasDe} from '../src/planos.ts';
import type {Toma} from '../src/animada/guion.ts';
import {desdesDe, escenasDe, fichasDe} from './plan.ts';
import {AUDIO, contarPalabras, contarSignos, estimarSegundos, listarMedios, plataformasPara, segundosFijosPorEscena} from './recursos.ts';

export type Nivel = 'error' | 'aviso' | 'info';
export type Problema = {nivel: Nivel; campo: string; mensaje: string; sugerencia?: string};
type Entorno = Record<string, string | undefined>;
export type Contexto = {
  dirPublic: string;
  env?: Entorno;
  hermanos?: Guion[]; // guiones con el mismo id en otros idiomas (comparten imágenes si coinciden)
};

const r = estilo.revision;

/** Busca un término como palabra suelta (no "text" dentro de "texture"); los que llevan signos ("n't"), como subcadena. */
export const contiene = (texto: string, termino: string) => {
  const t = termino.toLowerCase();
  if (!/^[a-z ]+$/.test(t)) return texto.toLowerCase().includes(t);
  return new RegExp(`(?<![a-z])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`, 'i').test(texto);
};

export const contarFrases = (texto: string) => texto.split(/[.!?…]+/).filter((f) => f.trim()).length;

export const hayProveedorImagenes = (env: Entorno) => Boolean(env.FAL_KEY || (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN));

/** Revisa un prompt de escena: estilo, texto en la imagen, negaciones y personajes sin definir. */
export const revisarPrompt = (prompt: string, personajes: Record<string, string>, campo: string): Problema[] => {
  const p: Problema[] = [];
  for (const [, nombre] of prompt.matchAll(/\{([^}]+)\}/g)) {
    if (!personajes[nombre]) {
      p.push({nivel: 'error', campo, mensaje: `Usa {${nombre}} pero no está en "personajes" ni en "lugares".`, sugerencia: `Añade ${nombre} a personajes o lugares con su descripción visual.`});
    }
  }
  const estiloUsado = r.promptEstilo.filter((t) => contiene(prompt, t));
  if (estiloUsado.length) {
    p.push({nivel: 'aviso', campo, mensaje: `Describe un estilo (${estiloUsado.join(', ')}): el estilo lo pone el proyecto y esto lo rompe.`, sugerencia: 'Describe solo quién, qué hace, dónde, la luz y el encuadre.'});
  }
  const texto = r.promptTexto.filter((t) => contiene(prompt, t));
  if (texto.length) {
    p.push({nivel: 'aviso', campo, mensaje: `Pide texto en la imagen (${texto.join(', ')}): los modelos lo dibujan mal.`, sugerencia: 'Quita carteles, letreros y títulos de la escena.'});
  }
  const negacion = r.promptNegacion.filter((t) => contiene(prompt, t));
  if (negacion.length) {
    p.push({nivel: 'aviso', campo, mensaje: `Describe lo que no se ve (${negacion.join(', ')}): el modelo suele quitar ropa o cambiar la cara.`, sugerencia: 'Describe lo que sí lleva o hay en la escena.'});
  }
  return p;
};

/** Ruta relativa a public/ que existe (archivo o carpeta con medios); si no, el error. */
const revisarRecurso = (dirPublic: string, ruta: string, extensiones: string[], campo: string): Problema[] => {
  try {
    listarMedios(dirPublic, ruta, extensiones);
    return [];
  } catch (e) {
    return [{nivel: 'error', campo, mensaje: e instanceof Error ? e.message : String(e)}];
  }
};

/** Modo video: un plano corto paga igual el clip más corto, y uno más largo que el clip más largo se ralentiza. */
const revisarPlanoClip = (segundos: number, campo: string): Problema[] => {
  const {duraciones, minPlanoSegundos} = estilo.clips;
  const mayor = duraciones[duraciones.length - 1];
  if (segundos < minPlanoSegundos) {
    return [{nivel: 'aviso', campo, mensaje: `Plano de ~${segundos.toFixed(1)} s: en modo video se paga igual un clip de ${duraciones[0]} s.`, sugerencia: `Une planos o alarga el texto: entre ${minPlanoSegundos} y ${mayor} s por plano.`}];
  }
  if (segundos > mayor) {
    return [{nivel: 'aviso', campo, mensaje: `Plano de ~${segundos.toFixed(1)} s: el clip más largo es de ${mayor} s y se ralentizará.`, sugerencia: 'Pártelo con otro plano (su "desde").'}];
  }
  return [];
};

type EscenaConCampo = {texto: string; imagen?: string; prompt?: string; planos?: {desde: string; imagen?: string; prompt?: string}[]; tomas?: Toma[]; campo: string};

/** Valida un guion (JSON ya leído). Devuelve el guion si cumple el esquema y todos los problemas encontrados. */
export const validarGuion = (datos: unknown, ctx: Contexto): {guion: Guion | null; problemas: Problema[]} => {
  const leido = esquemaGuion.safeParse(datos);
  if (!leido.success) {
    return {
      guion: null,
      problemas: leido.error.issues.map((i) => ({nivel: 'error' as const, campo: i.path.join('.'), mensaje: i.message})),
    };
  }
  const g = leido.data;
  const {dirPublic, env = process.env as Entorno, hermanos = []} = ctx;
  const problemas: Problema[] = [];

  if (g.formato === 'reel') {
    problemas.push(...revisarRecurso(dirPublic, g.musica, AUDIO, 'musica'));
    const fichas = fichasDe(g);
    g.items.forEach((item, i) => {
      if (contarFrases(item.texto) > r.frasesReel) {
        problemas.push({nivel: 'aviso', campo: `items.${i}.texto`, mensaje: `Tiene ${contarFrases(item.texto)} frases; un reel se lee bien con ${r.frasesReel} como máximo.`});
      }
      item.prompts.forEach((p, k) => problemas.push(...revisarPrompt(p, fichas, `items.${i}.prompts.${k}`)));
      if (item.musica) problemas.push(...revisarRecurso(dirPublic, item.musica, AUDIO, `items.${i}.musica`));
      if (g.animacion === 'video') problemas.push(...revisarPlanoClip(g.duracion / item.prompts.length, `items.${i}.prompts`));
    });
    if (g.animacion === 'video' && !env.FAL_KEY) {
      problemas.push({nivel: 'error', campo: 'animacion', mensaje: 'El modo video genera los clips en fal y falta FAL_KEY.', sugerencia: 'Añádela al .env de la raíz o usa "zoom" o "parallax".'});
    }
    if (!hayProveedorImagenes(env)) {
      problemas.push({nivel: 'error', campo: '', mensaje: 'No hay ningún proveedor de imágenes configurado (falta FAL_KEY o las claves de Cloudflare).', sugerencia: 'Añade al menos uno en el .env de la raíz.'});
    }
    return {guion: g, problemas};
  }

  problemas.push(...revisarRecurso(dirPublic, g.musica, AUDIO, 'musica'));
  const escenas: EscenaConCampo[] =
    g.formato === 'historia'
      ? g.escenas.map((e, i) => ({...e, campo: `escenas.${i}`}))
      : g.capitulos.flatMap((c, ci) => c.escenas.map((e, i) => ({...e, campo: `capitulos.${ci}.escenas.${i}`})));
  if (g.formato === 'resumen' && g.libro.portada && !fs.existsSync(path.join(dirPublic, g.libro.portada))) {
    problemas.push({nivel: 'error', campo: 'libro.portada', mensaje: `No existe la portada: ${g.libro.portada}`});
  }

  const {min, max} = r.palabrasEscena;
  const fichas = fichasDe(g);
  for (const e of escenas) {
    const palabras = contarPalabras([e.texto]);
    if (palabras < min || palabras > max) {
      problemas.push({nivel: 'aviso', campo: `${e.campo}.texto`, mensaje: `${palabras} palabras: lo cómodo es entre ${min} y ${max} (≈ 9 s por escena).`});
    }
    if (e.imagen && !fs.existsSync(path.join(dirPublic, e.imagen))) {
      problemas.push({nivel: 'error', campo: `${e.campo}.imagen`, mensaje: `No existe la imagen: ${e.imagen}`});
    }
    if (e.prompt) problemas.push(...revisarPrompt(e.prompt, fichas, `${e.campo}.prompt`));
    if (g.animacion === 'animada' && !e.tomas) {
      problemas.push({nivel: 'error', campo: e.campo, mensaje: 'Con "animacion": "animada" cada escena necesita "tomas".'});
    }
    if (g.animacion !== 'animada' && e.tomas) {
      problemas.push({nivel: 'error', campo: `${e.campo}.tomas`, mensaje: `Las "tomas" solo valen con "animacion": "animada" (este guion usa "${g.animacion}").`});
    }
    if (e.tomas && (e.imagen || e.prompt || e.planos)) {
      problemas.push({nivel: 'error', campo: e.campo, mensaje: 'Una escena con "tomas" no usa "imagen", "prompt" ni "planos": se pagarían imágenes que no se ven.', sugerencia: 'Quítalos.'});
    }
    (e.planos ?? []).forEach((pl, k) => {
      const campo = `${e.campo}.planos.${k}`;
      if (pl.imagen && !fs.existsSync(path.join(dirPublic, pl.imagen))) {
        problemas.push({nivel: 'error', campo: `${campo}.imagen`, mensaje: `No existe la imagen: ${pl.imagen}`});
      }
      if (pl.prompt) problemas.push(...revisarPrompt(pl.prompt, fichas, `${campo}.prompt`));
    });
    // cortes (planos o tomas): cada `desde` tiene que estar en el texto, en orden, y dejar al anterior tiempo de verse
    const lista = palabrasDe(e.texto);
    const desdes = desdesDe(e);
    const indices = indicesDe(lista, desdes);
    const campoCorte = (k: number) => (e.tomas ? `${e.campo}.tomas.${k + 1}` : `${e.campo}.planos.${k}`);
    desdes.forEach((desde, k) => {
      const campo = campoCorte(k);
      const i = indices[k];
      if (i === null) {
        problemas.push({
          nivel: 'error',
          campo: `${campo}.desde`,
          mensaje: `"${desde}" no está en el texto de la escena (después del plano anterior): no se sabe cuándo cortar.`,
          sugerencia: 'Copia literalmente la palabra o frase del texto donde debe entrar este plano; no puede ser la primera palabra.',
        });
        return;
      }
      const anterior = k === 0 ? 0 : indices[k - 1];
      if (anterior !== null && i - anterior < r.palabrasPlano.min) {
        problemas.push({nivel: 'aviso', campo: `${campo}.desde`, mensaje: `El plano anterior solo dura ${i - anterior} palabra(s): el corte se verá como un parpadeo.`, sugerencia: `Deja al menos ${r.palabrasPlano.min} palabras entre cortes.`});
      }
    });
    const ultimo = indices.length ? indices[indices.length - 1] : null;
    if (ultimo !== null && lista.length - ultimo < r.palabrasPlano.min) {
      problemas.push({nivel: 'aviso', campo: `${campoCorte(indices.length - 1)}.desde`, mensaje: `El último plano solo dura ${lista.length - ultimo} palabra(s): el corte se verá como un parpadeo.`});
    }
    // modo video: cada plano es un clip de 5 o 10 s. La duración estimada de la escena (voz más pausa, la cuenta
    // del render) se reparte entre sus planos según sus palabras; el render lo vuelve a medir con la voz real.
    if (g.animacion === 'video' && indices.every((x) => x !== null)) {
      const escenaSeg = estimarSegundos([e.texto], g.idioma) + estilo.narrado.pausaMs / 1000;
      const cortes = [0, ...(indices as number[]), lista.length];
      cortes.slice(1).forEach((c, k) => {
        problemas.push(...revisarPlanoClip((escenaSeg * (c - cortes[k])) / lista.length, k === 0 ? `${e.campo}.texto` : `${e.campo}.planos.${k - 1}.desde`));
      });
    }
  }
  if (g.animacion === 'video' && !env.FAL_KEY) {
    problemas.push({nivel: 'error', campo: 'animacion', mensaje: 'El modo video genera los clips en fal y falta FAL_KEY.', sugerencia: 'Añádela al .env de la raíz o usa "zoom" o "parallax".'});
  }

  const prompts = escenas.flatMap((e) => [e.prompt ?? '', ...(e.planos ?? []).map((pl) => pl.prompt ?? '')]);
  const usados = new Set(prompts.flatMap((p) => [...p.matchAll(/\{([^}]+)\}/g)].map((m) => m[1])));
  for (const [campo, fichasCampo] of [['personajes', g.personajes], ['lugares', g.lugares]] as const) {
    for (const nombre of Object.keys(fichasCampo)) {
      if (!usados.has(nombre)) problemas.push({nivel: 'info', campo: `${campo}.${nombre}`, mensaje: `${nombre} no aparece en ninguna escena.`});
    }
  }

  if (prompts.some(Boolean) && !hayProveedorImagenes(env)) {
    problemas.push({
      nivel: 'error',
      campo: '',
      mensaje: 'No hay ningún proveedor de imágenes configurado (falta FAL_KEY o las claves de Cloudflare).',
      sugerencia: 'Añade al menos uno en el .env de la raíz.',
    });
  }

  // Duración: la misma cuenta que el render (estilo.voz.estimacion), con el texto de portada y tarjetas incluido.
  const textos = escenasDe(g).map((e) => e.texto);
  const estimado = estimarSegundos(textos, g.idioma);
  const objetivo = g.duracionObjetivo;
  if (objetivo && Math.abs(estimado - objetivo) / objetivo > r.toleranciaDuracion) {
    const {porPalabra, porSigno} = estilo.voz.estimacion[g.idioma];
    const palabras = Math.round((objetivo - textos.length * segundosFijosPorEscena(g.idioma) - contarSignos(textos) * porSigno) / porPalabra);
    const pct = Math.round(((estimado - objetivo) / objetivo) * 100);
    problemas.push({
      nivel: 'aviso',
      campo: 'duracionObjetivo',
      mensaje: `La duración estimada (~${Math.round(estimado)} s) se aleja un ${pct > 0 ? '+' : ''}${pct} % del objetivo (${objetivo} s).`,
      sugerencia: `Ajusta el texto a unas ${palabras} palabras o cambia el objetivo a ${Math.round(estimado)} s.`,
    });
  }
  const verticales = g.orientaciones.includes('vertical');
  if (verticales && !plataformasPara('vertical', estimado).includes('ig')) {
    problemas.push({nivel: 'info', campo: 'duracionObjetivo', mensaje: `Con ~${Math.round(estimado)} s, el vertical no cabe en Instagram ni en Facebook (máx. 3 min).`});
  }

  for (const h of hermanos) {
    if (h.formato === 'reel' || h.id !== g.id || h.idioma === g.idioma) continue;
    const mismosPersonajes = JSON.stringify(h.personajes) === JSON.stringify(g.personajes);
    if (h.ambientacion !== g.ambientacion || !mismosPersonajes) {
      problemas.push({
        nivel: 'aviso',
        campo: h.ambientacion !== g.ambientacion ? 'ambientacion' : 'personajes',
        mensaje: `La versión "${h.idioma}" del mismo id tiene otra ${h.ambientacion !== g.ambientacion ? 'ambientación' : 'descripción de personajes'}: las imágenes no se compartirán y se pagarán dos veces.`,
        sugerencia: 'Copia exactamente la misma ambientación y personajes en los dos idiomas.',
      });
    }
  }
  return {guion: g, problemas};
};
