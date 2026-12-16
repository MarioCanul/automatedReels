import {test} from 'node:test';
import assert from 'node:assert/strict';
import {unirFrases} from '../src/frases.ts';

const cap = (text: string, startMs: number) => ({text, startMs, endMs: startMs + 250, timestampMs: startMs, confidence: null});

test('unirFrases junta "Entre Líneas" en un token y deja el resto igual', () => {
  const subs = [cap(' para', 0), cap(' más', 300), cap(' Entre', 600), cap(' Líneas.', 900)];
  const r = unirFrases(subs, ['Entre Líneas']);
  assert.deepEqual(r.map((c) => c.text), [' para', ' más', ' Entre Líneas.']);
  assert.deepEqual([r[2].startMs, r[2].endMs], [600, 1150]);
});

test('unirFrases no toca una frase incompleta ni palabras sueltas', () => {
  const subs = [cap(' entre', 0), cap(' nosotros', 300), cap(' Entre', 600)];
  assert.deepEqual(unirFrases(subs, ['Entre Líneas']), subs);
});
