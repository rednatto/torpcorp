import { expect, test } from 'vitest';
import { kvittolank, namnUrLank } from './kvittolank.ts';

const BAS = 'https://exempel.se/torp/kvitto/';

test('names survive the trip, whatever characters they hold', () => {
  const namn = ['Åsa Öberg', 'Kaj, d.y.', 'A&B #1 100%', 'Zoë'];
  const lank = new URL(kvittolank(BAS, namn));
  expect(namnUrLank(lank.hash)).toEqual(namn);
});

test('the names are only in the part of the link that is not sent to the host', () => {
  const lank = new URL(kvittolank(BAS, ['Asta', 'Birk']));
  expect(lank.href.replace(lank.hash, '')).toBe(BAS);
});

test('empty names and repeats are left out', () => {
  expect(namnUrLank('#namn=Asta,,%20Birk%20,Asta')).toEqual(['Asta', 'Birk']);
});

test.each(['', '#', '#namn=', '#annat=Asta', '#namn=%E0%A4%A'])('%j holds no names', (hash) => {
  expect(namnUrLank(hash)).toBeNull();
});
