import { expect, test } from 'vitest';
import { berakna } from '../core/berakna.ts';
import { del, familjetabellen, inbetalning, kostnad, kr } from '../core/fixturer.ts';
import type { Data } from '../core/schema.ts';
import { avgiftsposter, avgiftsrader, forvaltDatum } from './manadsavgifter.ts';

const med = (...poster: Data['poster']): Data => ({ ...familjetabellen, poster: [...familjetabellen.poster, ...poster] });
const kryssa = (rader: ReturnType<typeof avgiftsrader>) => rader.map((r) => ({ ...r, vald: true }));

test('a row for each member and family with something to pay, unchecked with the planned amount', () => {
  const rader = avgiftsrader(familjetabellen, '2026-01');
  expect(rader).toHaveLength(13);
  expect(rader.every((r) => !r.vald && r.registrerat === 0)).toBe(true);
  expect(rader.find((r) => r.nyckel === 'medlemsavgift-a4')).toMatchObject({ belopp: '1\u00a0500,00', kvar: kr(1500) });
  expect(rader.filter((r) => r.slag === 'bruksavgift')).toMatchObject([{ medlem: 'a1', belopp: '250,00' }, { medlem: 'b1' }]);
  expect(avgiftsrader(familjetabellen, '2025-12')).toEqual([]);
});

test('checking everyone pays exactly what the plan expects', () => {
  const poster = avgiftsposter(kryssa(avgiftsrader(familjetabellen, '2026-01')), '2026-01-25', familjetabellen);
  expect(new Set(poster.map((p) => p.id)).size).toBe(13);
  const { inbetalningar } = berakna(med(...poster), 2026, '2026-01');
  expect([...inbetalningar.medlemmar, ...inbetalningar.familjer].every((l) => l.kvar === 0)).toBe(true);
});

test('what is already registered in the month is shown, and the rest is suggested', () => {
  const rader = avgiftsrader(med(inbetalning('x', 'a1', kr(200)), inbetalning('y', 'a2', kr(50)), inbetalning('z', 'a2', kr(500), { slag: 'insats' })), '2026-01');
  expect(rader.find((r) => r.nyckel === 'medlemsavgift-a1')).toMatchObject({ registrerat: kr(200), belopp: '', klar: true });
  expect(rader.find((r) => r.nyckel === 'medlemsavgift-a2')).toMatchObject({ registrerat: kr(50), belopp: '150,00', klar: false });
});

test('someone who has paid ahead or has credit from an outlay is done, but can still be checked', () => {
  const utlagg = kostnad('u', [del(kr(300))], { datum: '2026-01-20', betaldAv: { medlem: 'a2' } });
  const rader = avgiftsrader(med(inbetalning('x', 'a1', kr(1200)), utlagg), '2026-02');
  expect(rader.find((r) => r.nyckel === 'medlemsavgift-a1')).toMatchObject({ klar: true, kvar: kr(-800), belopp: '200,00' });
  expect(rader.find((r) => r.nyckel === 'medlemsavgift-a2')).toMatchObject({ klar: false, kvar: kr(100) });
});

test('the member who last paid the bruksavgift is suggested', () => {
  const data = med(inbetalning('x', 'a3', kr(250), { slag: 'bruksavgift', datum: '2026-01-10' }));
  expect(avgiftsrader(data, '2026-02').find((r) => r.nyckel === 'bruksavgift-a')).toMatchObject({ medlem: 'a3', belopp: '250,00' });
});

test('only checked rows are saved, with changed amounts and free ids', () => {
  const rader = avgiftsrader(familjetabellen, '2026-01');
  Object.assign(rader[0]!, { vald: true, belopp: '1 000' });
  const [forsta, ...ovriga] = avgiftsposter(rader, '2026-01-25', familjetabellen);
  expect(ovriga).toEqual([]);
  expect(forsta).toMatchObject({ medlem: 'a1', belopp: kr(1000), slag: 'medlemsavgift', datum: '2026-01-25' });
  expect(avgiftsposter(rader, '2026-01-25', med(forsta!))[0]!.id).not.toBe(forsta!.id);
});

test('unreadable and empty amounts are refused by name', () => {
  const rader = avgiftsrader(familjetabellen, '2026-01');
  Object.assign(rader[0]!, { vald: true, belopp: '2oo' });
  expect(() => avgiftsposter(rader, '2026-01-25', familjetabellen)).toThrow('A 1');
  rader[0]!.belopp = '0';
  expect(() => avgiftsposter(rader, '2026-01-25', familjetabellen)).toThrow('A 1');
});

test('the suggested date is today, or the last day of another month', () => {
  expect(forvaltDatum('2026-03', '2026-03-09')).toBe('2026-03-09');
  expect(forvaltDatum('2026-02', '2026-03-09')).toBe('2026-02-28');
});
