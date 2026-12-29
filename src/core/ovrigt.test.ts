import { expect, test } from 'vitest';
import { del, installningar, kostnad } from './fixturer.ts';
import { kostnadsrubrik } from './rubrik.ts';
import { medOvrigt } from './standardkategorier.ts';

test('the category Övrigt is added only when a post needs it and it is missing', () => {
  const inst = installningar();
  const post = kostnad('x', [del(1, { kategori: 'ovrigt' })]);
  expect(medOvrigt(inst, [kostnad('y', [del(1)])])).toBe(inst);
  const ny = medOvrigt(inst, [post]);
  expect(ny.kategorier.at(-1)).toEqual({ id: 'ovrigt', namn: 'Övrigt' });
  expect(medOvrigt(ny, [post])).toBe(ny);
});

test('a cost is titled by what it is for, or else by the supplier', () => {
  expect(kostnadsrubrik(kostnad('x', [del(1)], { leverantor: 'Macken', notering: 'Bensin\ntill röjsågen' }))).toBe('Bensin');
  expect(kostnadsrubrik(kostnad('x', [del(1)], { leverantor: 'Macken' }))).toBe('Macken');
});
