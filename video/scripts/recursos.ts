// Música, fondos y duración estimada: lógica pura (más un listado de carpetas) para que se pueda probar sin renderizar.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {estilo} from '../src/estilo.ts';

export const AUDIO = ['.mp3', '.wav', '.m4a', '.ogg'];
export const VIDEO = ['.mp4', '.mov', '.webm'];

/**
 * Archivos de medios de una ruta relativa a `base` (video/public/): el archivo mismo o, si es carpeta,
 * todos los de sus subcarpetas con esas extensiones, ordenados. Devuelve rutas relativas con "/".
 */
export const listarMedios = (base: string, ruta: string, extensiones: string[]): string[] => {
  const absoluta = path.join(base, ruta);
  if (!fs.existsSync(absoluta)) throw new Error(`No existe ${absoluta}`);
  if (fs.statSync(absoluta).isFile()) return [ruta];
  const archivos = (fs.readdirSync(absoluta, {recursive: true}) as string[])
    .filter((f) => extensiones.includes(path.extname(f).toLowerCase()) && fs.statSync(path.join(absoluta, f)).isFile())
    .map((f) => path.posix.join(ruta, f.split(path.sep).join('/')))
    .sort();
  if (archivos.length === 0) throw new Error(`La carpeta ${absoluta} no tiene archivos ${extensiones.join(', ')}`);
  return archivos;
};

/** Como listarMedios, pero una ruta que no existe es una lista vacía (recursos opcionales, como sfx/). */
export const listarOpcional = (base: string, ruta: string, extensiones: string[]): string[] =>
  fs.existsSync(path.join(base, ruta)) ? listarMedios(base, ruta, extensiones) : [];

/** Rota la lista para que empiece en una posición que depende de `clave`: el mismo guion, la misma pista. */
export const rotar = <T>(lista: T[], clave: string): T[] => {
  const inicio = parseInt(createHash('sha1').update(clave).digest('hex').slice(0, 8), 16) % lista.length;
  return [...lista.slice(inicio), ...lista.slice(0, inicio)];
};

type Idioma = keyof typeof estilo.voz.estimacion;

export const contarPalabras = (textos: string[]) => textos.join(' ').split(/\s+/).filter(Boolean).length;
export const contarSignos = (textos: string[]) => (textos.join(' ').match(/[.,;:!?¿¡]/g) ?? []).length;

/** Segundos fijos de cada escena: los silencios del audio de voz más la pausa tras ella. */
export const segundosFijosPorEscena = (idioma: Idioma) => estilo.voz.estimacion[idioma].porEscena + estilo.narrado.pausaMs / 1000;

/** Segundos que durará la narración de estos textos (uno por escena). */
export const estimarSegundos = (textos: string[], idioma: Idioma): number => {
  const {porPalabra, porSigno} = estilo.voz.estimacion[idioma];
  return contarPalabras(textos) * porPalabra + contarSignos(textos) * porSigno + textos.length * segundosFijosPorEscena(idioma);
};

/**
 * Imágenes generadas de una carpeta de caché que ya no usa ningún guion. Solo considera las que
 * genera el render (NN_<hash>.jpg, planos NN-P_<hash>.jpg y mapas prof_<hash>.png): una imagen que puso el usuario (p. ej. portada.jpg) nunca es huérfana.
 */
export const huerfanas = (archivos: string[], usadas: Set<string>): string[] =>
  archivos.filter((f) => /^(\d{2}(-\d+)?_[0-9a-f]{10}\.jpg|prof_[0-9a-f]{10}\.png)$/.test(f) && !usadas.has(f));

type Orientacion = 'vertical' | 'horizontal';
const limites: Record<string, Partial<Record<Orientacion, number>>> = estilo.plataformas;

/** Abreviaturas de las plataformas que aceptan un video, unidas por _ en el orden de estilo.plataformas. */
export const plataformasPara = (orientacion: Orientacion, segundos: number): string =>
  Object.entries(limites)
    .filter(([, l]) => segundos <= (l[orientacion] ?? -1))
    .map(([p]) => p)
    .join('_');

/** Archivos de salida/ que son versiones de un video (base.mp4 o base_<plataformas>.mp4): el re-render los sustituye. */
export const versionesDe = (archivos: string[], base: string): string[] => {
  const re = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(_(${Object.keys(limites).join('|')}))*\\.mp4$`);
  return archivos.filter((f) => re.test(f));
};
