import { describe, expect, test } from 'vitest';
import { del, familjetabellen, installningar, kostnad, kr, sopfakturan } from './fixturer.ts';
import { kontrollera, momsAvviker } from './kontroll.ts';
import { Installningar, Post } from './schema.ts';

const giltig = (varde: unknown) => Post.safeParse(varde).success;

describe('Post', () => {
  test('parts must add up to the total, to the öre', () => {
    expect(giltig(sopfakturan)).toBe(true);
    expect(giltig({ ...sopfakturan, total: sopfakturan.total + 1 })).toBe(false);
  });

  test('rejects dates that do not exist and reversed periods', () => {
    expect(giltig(kostnad('x', [del(1)], { datum: '2024-02-29' }))).toBe(true);
    expect(giltig(kostnad('x', [del(1)], { datum: '2026-02-29' }))).toBe(false);
    expect(giltig(kostnad('x', [del(1)], { period: { from: '2026-02-01', tom: '2026-01-31' } }))).toBe(false);
  });

  test('rejects fractions of an öre, missing parts and unknown keys', () => {
    expect(giltig(kostnad('x', [del(0.5)]))).toBe(false);
    expect(giltig(kostnad('x', []))).toBe(false);
    expect(giltig({ ...sopfakturan, extra: 1 })).toBe(false);
  });

  test('ids and file names cannot leave the data folder', () => {
    expect(giltig({ ...sopfakturan, id: '../x' })).toBe(false);
    const underlag = (fil: string) => ({ ...sopfakturan, underlag: [{ fil, sha256: 'a'.repeat(64) }] });
    expect(giltig(underlag('faktura.pdf'))).toBe(true);
    for (const fil of ['../faktura.pdf', 'a/b.pdf', 'a\\b.pdf', '.dold', '']) expect(giltig(underlag(fil))).toBe(false);
  });
});

describe('Installningar', () => {
  test('share defaults to 1', () => {
    const { familjer, ...ovrigt } = installningar();
    const utanAndel = familjer.map(({ id, namn }) => ({ id, namn }));
    expect(Installningar.parse({ ...ovrigt, familjer: utanAndel }).familjer[0]!.andel).toBe(1);
  });

  test('requires the category fastighetsavgift', () => {
    expect(Installningar.safeParse(installningar({ kategorier: [{ id: 'el', namn: 'El' }] })).success).toBe(false);
  });
});

describe('kontrollera', () => {
  test('accepts the fixtures', () => {
    expect(kontrollera(familjetabellen)).toEqual([]);
  });

  test('finds references to things that do not exist, and duplicate ids', () => {
    const fel = kontrollera({
      installningar: installningar({ plan: [{ medlem: 'okand', manadsbelopp: 1, from: '2026-01' }] }),
      poster: [
        kostnad('x', [del(1, { kategori: 'okand', fallerPa: { brukare: ['okand'] } })], { betaldAv: { medlem: 'okand' } }),
        kostnad('x', [del(1)]),
      ],
    });
    expect(fel).toHaveLength(5);
  });
});

describe('moms check', () => {
  test('flags the napkin figures of the garbage bill', () => {
    expect(sopfakturan.delar.map(momsAvviker)).toEqual([true, true]);
  });

  test.each([
    [125, 25, false],
    [112, 12, false],
    [106, 6, false],
    [100, 0, false],
    [125, 25.5, false],
    [125, 27.5, true],
    [-125, -25, false],
  ])('%d kr with %d kr moms: %s', (belopp, moms, avviker) => {
    expect(momsAvviker({ belopp: kr(belopp), moms: kr(moms) })).toBe(avviker);
  });
});
