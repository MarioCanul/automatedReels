import {loadFont} from '@remotion/fonts';
import {staticFile} from 'remotion';
import {estilo} from './estilo.ts';

// Promesa compartida: los componentes que miden texto esperan a que la fuente esté lista.
export const fuenteLista = loadFont({
  family: estilo.fuente.familia,
  url: staticFile(estilo.fuente.archivo),
  weight: estilo.fuente.peso,
  style: estilo.fuente.estilo,
});
