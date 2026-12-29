import { describe, expect, test } from 'vitest';
import { del, installningar, kostnad, kr, sopfakturan } from '../core/fixturer.ts';
import type { Data } from '../core/schema.ts';
import { forifyll, formularFranKostnad, formularFranKvitto, nyRad, tolkaFormular, tomtFormular, type Kostnadsformular } from './formular.ts';
import { ledigtId, slug } from '../core/id.ts';
import { periodRunt, periodtypFor } from './period.ts';

const inst = installningar({ bruksavgifter: ['a', 'b'].map((familj) => ({ familj, manadsbelopp: 1, from: '2026-01' })) });
const fast = { id: sopfakturan.id, underlag: [] };

const sopformular = (andringar: Partial<Kostnadsformular> = {}): Kostnadsformular => {
  const f = tomtFormular(inst, '2026-03-01');
  return {
    ...f,
    leverantor: 'Sopbolaget',
    periodtyp: 'ar',
    from: '2026-01-01',
    tom: '2026-12-31',
    total: '1 300,00 kr',
    momssumma: '300',
    rader: f.rader.map((r, i) => ({ ...r, belopp: ['600,00', '400'][i]!, kategori: 'sopor', skattekoppling: 'medlemsverksamhet' as const })),
    ...andringar,
  };
};

describe('the garbage bill in the form', () => {
  test('moms as one sum, amounts without moms', () => {
    const t = tolkaFormular(sopformular(), fast);
    expect(t.fel).toEqual([]);
    expect(t.differens).toBe(0);
    expect(t.kostnad).toEqual(sopfakturan);
  });

  test('moms per row, amounts without moms', () => {
    const f = sopformular({ momslage: 'rad', momssumma: '' });
    f.rader = f.rader.map((r, i) => ({ ...r, moms: ['180', '120'][i]! }));
    expect(tolkaFormular(f, fast).kostnad).toEqual(sopfakturan);
  });

  test('moms as one sum, amounts with moms', () => {
    const f = sopformular({ inklMoms: true });
    f.rader = f.rader.map((r, i) => ({ ...r, belopp: ['780', '520'][i]! }));
    expect(tolkaFormular(f, fast).kostnad).toEqual(sopfakturan);
  });

  test('cannot be saved while the rows differ from the total, even by an öre', () => {
    const t = tolkaFormular(sopformular({ total: '1 300,01' }), fast);
    expect(t.differens).toBe(1);
    expect(t.kostnad).toBeNull();
  });
});

describe('form', () => {
  test('a saved cost can be opened and saved unchanged', () => {
    const k = kostnad('x', [del(kr(-12.34), { moms: kr(-1.01) }), del(1, { fallerPa: { brukare: ['c'] }, lopande: false })], {
      notering: 'Kredit',
      betaldAv: { medlem: 'a1' },
      period: { from: '2026-02-03', tom: '2026-02-09' },
    });
    expect(tolkaFormular(formularFranKostnad(k), { id: 'x', underlag: [] }).kostnad).toEqual(k);
  });

  test('empty rows are left out, unreadable amounts are errors', () => {
    const f = sopformular({ total: '600', momssumma: '' });
    f.rader[1]!.belopp = '';
    expect(tolkaFormular(f, fast).kostnad!.delar).toHaveLength(1);
    f.rader[1]!.belopp = '4oo';
    const t = tolkaFormular(f, fast);
    expect(t.kostnad).toBeNull();
    expect(t.differens).toBeNull();
    expect(t.fel).toEqual(['Rad 2, belopp: ”4oo” är inget belopp']);
  });

  test('the latest bill from the supplier fills in everything but amounts', () => {
    const aldre = { ...sopfakturan, id: 'aldre', datum: '2025-01-01', delar: [del(kr(1300))] };
    const f = { ...tomtFormular(inst, '2027-02-01'), leverantor: ' sopbolaget ' };
    f.rader[0]!.belopp = '650';
    const { rader } = forifyll(f, [sopfakturan, aldre]);
    expect(rader).toEqual([
      nyRad({ belopp: '650', kategori: 'sopor', skattekoppling: 'medlemsverksamhet' }),
      nyRad({ kategori: 'sopor', skattekoppling: 'medlemsverksamhet', fallerPa: 'brukare', brukare: ['a', 'b'] }),
    ]);
  });

  test('a receipt from Kvitto can be saved without edits', () => {
    const data: Data = { installningar: inst, poster: [] };
    const f = formularFranKvitto(
      { format: 'torpkassa-kvitto', version: 1, betaldAv: 'a 1', belopp: 61250, datum: '2026-07-14', kategori: 'drivmedel', notering: 'Bensin', filer: [] },
      data,
    );
    expect(tolkaFormular(f, { id: 'y', underlag: [] }).kostnad).toEqual(
      kostnad('y', [del(61250, { kategori: 'drivmedel', skattekoppling: 'oklart' })], {
        leverantor: 'Bensin',
        datum: '2026-07-14',
        period: { from: '2026-07-14', tom: '2026-07-14' },
        betaldAv: { medlem: 'a1' },
      }),
    );
  });

  test('an unknown payer has to be chosen, and never becomes the pot', () => {
    const f = formularFranKvitto(
      { format: 'torpkassa-kvitto', version: 1, betaldAv: 'Okänd', belopp: 100, datum: '2026-07-14', kategori: 'El', notering: '', filer: [] },
      { installningar: inst, poster: [] },
    );
    expect(tolkaFormular(f, { id: 'y', underlag: [] }).fel).toContain('Välj vem som har betalat');
  });
});

test('periods', () => {
  expect(periodRunt('manad', '2028-02-10')).toEqual({ from: '2028-02-01', tom: '2028-02-29' });
  expect(periodRunt('kvartal', '2026-12-31')).toEqual({ from: '2026-10-01', tom: '2026-12-31' });
  expect(periodRunt('kvartal', '2026-01-31', -1)).toEqual({ from: '2025-10-01', tom: '2025-12-31' });
  expect(periodRunt('ar', '2026-05-05', 1)).toEqual({ from: '2027-01-01', tom: '2027-12-31' });
  expect(periodtypFor({ from: '2026-04-01', tom: '2026-06-30' })).toBe('kvartal');
  expect(periodtypFor({ from: '2026-04-01', tom: '2026-05-31' })).toBe('egen');
});

test('ids', () => {
  expect(slug('Elnätet & Söner AB')).toBe('elnatet-soner-ab');
  expect(slug('***')).toBe('post');
  expect(ledigtId('x', ['X', 'x-2'])).toBe('x-3');
});
