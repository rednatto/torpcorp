import { describe, expect, test } from 'vitest';
import { del, installningar, kostnad, kr, sopfakturan } from '../core/fixturer.ts';
import type { Data } from '../core/schema.ts';
import { bytDatum, forifyll, formularFranKostnad, formularFranKvitto, fyllFranUnderlag, laggTillRad, nyRad, taBortRad, tolkaFormular, tomtFormular, type Kostnadsformular } from './formular.ts';
import { ledigtId, slug } from '../core/id.ts';
import { periodRunt, periodtypFor } from './period.ts';

const inst = installningar({ bruksavgifter: ['a', 'b'].map((familj) => ({ familj, manadsbelopp: 1, from: '2026-01' })) });
const fast = { id: sopfakturan.id, underlag: [] };

const sopformular = (andringar: Partial<Kostnadsformular> = {}): Kostnadsformular => {
  const f = tomtFormular('2026-03-01');
  laggTillRad(f, inst);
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
    const f = { ...tomtFormular('2027-02-01'), leverantor: ' sopbolaget ' };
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
      { format: 'torpkassa-kvitto', version: 1, betaldAv: 'a 1', belopp: 61250, datum: '2026-07-14', kategori: 'drivmedel', leverantor: 'Macken', notering: 'Bensin', filer: [] },
      data,
    );
    expect(tolkaFormular(f, { id: 'y', underlag: [] }).kostnad).toEqual(
      kostnad('y', [del(61250, { kategori: 'drivmedel', skattekoppling: 'oklart' })], {
        leverantor: 'Macken',
        notering: 'Bensin',
        datum: '2026-07-14',
        period: { from: '2026-07-14', tom: '2026-07-14' },
        betaldAv: { medlem: 'a1' },
      }),
    );
  });

  test('an unknown payer has to be chosen, and never becomes the pot', () => {
    const f = formularFranKvitto(
      { format: 'torpkassa-kvitto', version: 1, betaldAv: 'Okänd', belopp: 100, datum: '2026-07-14', kategori: 'El', leverantor: '', notering: '', filer: [] },
      { installningar: inst, poster: [] },
    );
    expect(tolkaFormular(f, { id: 'y', underlag: [] }).fel).toEqual(['Välj vem som har betalat']);
  });

  test('one row needs only a total, and takes all of the moms', () => {
    const f = { ...tomtFormular('2026-03-01'), leverantor: 'Elnätet', total: '1 250', momssumma: '250' };
    expect(tolkaFormular(f, fast).kostnad!.delar).toEqual([
      del(kr(1250), { moms: kr(250), kategori: 'ovrigt', skattekoppling: 'oklart' }),
    ]);
    expect(tolkaFormular({ ...f, momssumma: '' }, fast).kostnad!.delar[0]!.moms).toBe(0);
  });

  test('a saved cost with one row can be opened, split and saved unchanged', () => {
    const k = kostnad('x', [del(kr(125), { moms: kr(25) })]);
    const f = formularFranKostnad(k);
    expect(tolkaFormular(f, { id: 'x', underlag: [] }).kostnad).toEqual(k);
    laggTillRad(f, inst);
    expect(f.rader.map((r) => r.belopp)).toEqual(['', '']);
    expect(f.rader[1]).toMatchObject({ kategori: 'forsakring', fallerPa: 'brukare', brukare: ['a', 'b'] });
  });

  test('removing the second row keeps all of the moms', () => {
    const f = formularFranKostnad(sopfakturan);
    taBortRad(f, 1);
    expect(tolkaFormular(f, fast).kostnad!.delar).toMatchObject([{ belopp: kr(1300), moms: kr(300), fallerPa: 'alla' }]);
  });

  test('a supplier or a description is enough', () => {
    const f = { ...tomtFormular('2026-03-01'), total: '10' };
    expect(tolkaFormular(f, fast).fel).toEqual(['Skriv leverantör eller vad det gäller']);
    expect(tolkaFormular({ ...f, notering: 'Bensin' }, fast).kostnad).toMatchObject({ leverantor: '', notering: 'Bensin' });
  });

  test('the period follows the date until it has been changed', () => {
    const f = tomtFormular('2026-03-01');
    bytDatum(f, '2026-05-09');
    expect(f).toMatchObject({ datum: '2026-05-09', from: '2026-05-01', tom: '2026-05-31' });
    Object.assign(f, periodRunt('manad', '2026-01-01'));
    bytDatum(f, '2026-06-01');
    expect(f.from).toBe('2026-01-01');
  });
});

describe('clicking in a bill', () => {
  const start = () => tomtFormular('2026-03-01');
  const ord = { text: 'Elnätet AB' };
  const datum = { text: '9 maj 2026', datum: '2026-05-09' };
  const belopp = { text: '600,00 kr', ore: 60000, saker: true };

  test('text goes to the supplier, then amounts follow', () => {
    const f = start();
    expect(fyllFranUnderlag(f, 'leverantor', ord)).toBe('total');
    expect(fyllFranUnderlag(f, 'total', belopp)).toBe('momssumma');
    expect(f).toMatchObject({ leverantor: 'Elnätet AB', total: '600,00' });
  });

  test('a date goes to the date and an amount to the total, whichever text field is chosen', () => {
    const f = start();
    expect(fyllFranUnderlag(f, 'total', datum)).toBe('total');
    expect(f.datum).toBe('2026-05-09');
    expect(fyllFranUnderlag(f, 'leverantor', belopp)).toBe('momssumma');
    expect(f).toMatchObject({ leverantor: '', total: '600,00' });
  });

  test('own period dates are filled one after the other', () => {
    const f = { ...start(), periodtyp: 'egen' as const };
    expect(fyllFranUnderlag(f, 'from', datum)).toBe('tom');
    expect(f).toMatchObject({ from: '2026-05-09', datum: '2026-03-01' });
  });

  test('something that does not fit changes nothing', () => {
    const f = start();
    expect(fyllFranUnderlag(f, 'total', ord)).toBeUndefined();
    expect(fyllFranUnderlag(f, 'leverantor', { text: '88123', ore: 8812300, saker: false })).toBeUndefined();
    expect(f).toEqual(start());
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
