// Validaciones del guion antes de gastar nada: las mismas en la terminal (render.ts) y en la app.
// Cada problema dice en qué campo está (ruta tipo "capitulos.1.escenas.0.prompt") para marcarlo en la interfaz.
import fs from 'node:fs';
import path from 'node:path';
import {estilo} from '../src/estilo.ts';
import {esquemaGuion, type Guion} from '../src/esquema.ts';
import {escenasDe} from './plan.ts';
import {AUDIO, VIDEO, contarPalabras, contarSignos, estimarSegundos, listarMedios, plataformasPara, segundosFijosPorEscena} from './recursos.ts';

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
      p.push({nivel: 'error', campo, mensaje: `Usa {${nombre}} pero no está en "personajes".`, sugerencia: `Añade ${nombre} a personajes con su descripción visual.`});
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

type EscenaConCampo = {texto: string; imagen?: string; prompt?: string; campo: string};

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
    problemas.push(...revisarRecurso(dirPublic, g.fondo, VIDEO, 'fondo'), ...revisarRecurso(dirPublic, g.musica, AUDIO, 'musica'));
    g.items.forEach((item, i) => {
      if (contarFrases(item.texto) > r.frasesReel) {
        problemas.push({nivel: 'aviso', campo: `items.${i}.texto`, mensaje: `Tiene ${contarFrases(item.texto)} frases; un reel se lee bien con ${r.frasesReel} como máximo.`});
      }
      if (item.fondo) problemas.push(...revisarRecurso(dirPublic, item.fondo, VIDEO, `items.${i}.fondo`));
      if (item.musica) problemas.push(...revisarRecurso(dirPublic, item.musica, AUDIO, `items.${i}.musica`));
    });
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
  for (const e of escenas) {
    const palabras = contarPalabras([e.texto]);
    if (palabras < min || palabras > max) {
      problemas.push({nivel: 'aviso', campo: `${e.campo}.texto`, mensaje: `${palabras} palabras: lo cómodo es entre ${min} y ${max} (≈ 9 s por escena).`});
    }
    if (e.imagen && !fs.existsSync(path.join(dirPublic, e.imagen))) {
      problemas.push({nivel: 'error', campo: `${e.campo}.imagen`, mensaje: `No existe la imagen: ${e.imagen}`});
    }
    if (e.prompt) problemas.push(...revisarPrompt(e.prompt, g.personajes, `${e.campo}.prompt`));
  }

  const usados = new Set(escenas.flatMap((e) => [...(e.prompt ?? '').matchAll(/\{([^}]+)\}/g)].map((m) => m[1])));
  for (const nombre of Object.keys(g.personajes)) {
    if (!usados.has(nombre)) problemas.push({nivel: 'info', campo: `personajes.${nombre}`, mensaje: `${nombre} no aparece en ninguna escena.`});
  }

  if (escenas.some((e) => e.prompt) && !hayProveedorImagenes(env)) {
    problemas.push({
      nivel: 'error',
      campo: '',
      mensaje: 'No hay ningún proveedor de imágenes configurado (falta FAL_KEY o las claves de Cloudflare).',
      sugerencia: 'Añade al menos uno en el .env de la raíz. Los reels de frase sí funcionan sin ellos.',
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
  const verticales = g.formato === 'historia' || g.orientaciones.includes('vertical');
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
