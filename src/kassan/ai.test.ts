import { expect, test } from 'vitest';
import { installningar, kr, sopfakturan } from '../core/fixturer.ts';
import type { Data } from '../core/schema.ts';
import { byggFraga, fyllFranSvar, tolkaSvar } from './ai.ts';
import { tolkaFormular, tomtFormular } from './formular.ts';

const inst = installningar({ bruksavgifter: ['a', 'b'].map((familj) => ({ familj, manadsbelopp: 1, from: '2026-01' })) });
const data: Data = { installningar: inst, poster: [] };
const fast = { id: 'sopor', underlag: [] };

const svar = {
  leverantor: 'Sopbolaget', beskrivning: null as string | null, datum: '2026-03-01', period: { from: '2026-01-01', tom: '2026-12-31' },
  total: 1300, moms: 300,
  rader: [
    { belopp: 780, moms: 180, kategori: 'sopor', typ: 'fast' },
    { belopp: '520.00', moms: '120', kategori: 'sopor', typ: 'forbrukning' },
  ],
};

test('the question holds the text of the bill and the categories, but no names from the förening', () => {
  const fraga = byggFraga('Att betala 1 300,00 kr', inst.kategorier);
  expect(fraga).toContain('Att betala 1 300,00 kr');
  expect(fraga).toContain('fastighetsavgift');
  for (const { namn } of [...inst.familjer, ...inst.medlemmar]) expect(fraga).not.toContain(namn);
  expect(byggFraga(null, inst.kategorier)).toContain('bifogat');
});

test('an answer with text around it fills in the garbage bill', () => {
  const f = fyllFranSvar(tomtFormular('2027-01-01'), tolkaSvar(`Här är svaret:\n\`\`\`json\n${JSON.stringify(svar)}\n\`\`\``), data);
  const { kostnad } = tolkaFormular(f, fast);
  expect({ ...kostnad, delar: kostnad!.delar.map((d) => ({ ...d, skattekoppling: 'medlemsverksamhet' })) }).toEqual(sopfakturan);
});

test('one row becomes a simple bill, and unknown categories become Övrigt', () => {
  const f = fyllFranSvar(tomtFormular('2027-01-01'), tolkaSvar(JSON.stringify({ total: 612.5, moms: 122.5, rader: [{ belopp: 612.5, kategori: 'hittepa' }] })), data);
  expect(f.datum).toBe('2027-01-01');
  expect(tolkaFormular({ ...f, leverantor: 'X' }, fast).kostnad!.delar).toMatchObject([{ belopp: kr(612.5), moms: kr(122.5), kategori: 'ovrigt' }]);
});

test('details from an earlier bill are kept when the rows match', () => {
  const f = fyllFranSvar(tomtFormular('2027-01-01'), tolkaSvar(JSON.stringify(svar)), { ...data, poster: [sopfakturan] });
  expect(f.rader.map((r) => r.skattekoppling)).toEqual(['medlemsverksamhet', 'medlemsverksamhet']);
  expect(tolkaFormular(f, fast).kostnad).toEqual(sopfakturan);
});

test('a wrong sum is caught by the ordinary check', () => {
  const f = fyllFranSvar(tomtFormular('2027-01-01'), tolkaSvar(JSON.stringify({ ...svar, total: 1301 })), data);
  expect(tolkaFormular(f, fast)).toMatchObject({ differens: 100, kostnad: null });
});

test.each(['', 'Jag kan inte läsa bilden', '{"total": ', '{"hej": 1}', '[]'])('%j is refused', (text) => {
  expect(() => tolkaSvar(text)).toThrow();
});
