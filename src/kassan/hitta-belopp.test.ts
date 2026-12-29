import { expect, test } from 'vitest';
import { enkelPdf } from '../../scripts/enkel-pdf.ts';
import { installningar, sopfakturan } from '../core/fixturer.ts';
import { fyllFalt, laggTillRad, tolkaFormular, tomtFormular, type Beloppsfalt } from './formular.ts';
import { beloppVid, hittaBelopp, hittaTraffar, traffVid, type Textbit } from './hitta-belopp.ts';
import { oppnaPdf, textbitar } from './pdf.ts';

const PDFJS = new URL('../../node_modules/pdfjs-dist/', import.meta.url).href;

const rad = (y: number, ...bitar: [str: string, x: number][]): Textbit[] =>
  bitar.map(([str, x]) => ({ str, x, y, width: str.length * 5, height: 10 }));
const ore = (...bitar: Textbit[]) => hittaBelopp(bitar).map((r) => r.ore);

test('finds amounts inside running text', () => {
  expect(ore(...rad(0, ['Årsavgift 1\u00a0234,50 kr exkl. moms', 0]))).toEqual([123450]);
  expect(ore(...rad(0, ['Kredit -50,00 och 12,00-', 0]))).toEqual([-5000, -1200]);
});

test('joins an amount that is split over several pieces', () => {
  const [ruta, ...fler] = hittaBelopp(rad(0, ['1', 100], ['234', 108], [',50', 123], [' ', 138], ['kr', 141]));
  expect(fler).toEqual([]);
  expect(ruta).toMatchObject({ ore: 123450, x: 100, width: 51, saker: true });
});

test('keeps columns apart', () => {
  expect(ore(...rad(0, ['12', 0], ['600,00', 100], ['750,00', 200]))).toEqual([1200, 60000, 75000]);
});

test('leaves out dates, percentages and reference numbers', () => {
  expect(ore(...rad(0, ['2026-03-01 25% 25 % 556677-1234 10:30 A123 1/12', 0]))).toEqual([]);
  expect(hittaBelopp(rad(0, ['År 2026', 0]))[0]!.saker).toBe(false);
});

test('finds dates, amounts and plain text at a point', () => {
  const traffar = hittaTraffar(rad(0, ['Elnätet AB', 0], ['9 maj 2026', 200], ['600,00 kr', 400]));
  expect(traffVid(traffar, 10, 5)).toMatchObject({ text: 'Elnätet AB' });
  expect(traffVid(traffar, 205, 5)).toMatchObject({ datum: '2026-05-09' });
  expect(traffVid(traffar, 410, 5)).toMatchObject({ ore: 60000, saker: true });
  expect(traffVid(traffar, 700, 5)).toBeUndefined();
});

test('finds the amount at a point', () => {
  const rutor = hittaBelopp([...rad(0, ['600,00', 100]), ...rad(20, ['400,00', 100])]);
  expect(beloppVid(rutor, 110, 25)!.ore).toBe(40000);
  expect(beloppVid(rutor, 50, 25)).toBeUndefined();
});

test('the garbage bill, entered by clicking amounts in a PDF, gives the figures of the fixture', async () => {
  const pdf = await oppnaPdf(
    enkelPdf(['Sopbolaget AB', 'Faktura 2026-0117', 'Fast del 600,00 kr', 'Rörlig del 400,00 kr', 'Moms 300,00 kr', 'Att betala 1 300,00 kr']),
    PDFJS,
    `${PDFJS}legacy/build/pdf.worker.mjs`,
  );
  const page = await pdf.getPage(1);
  const rutor = hittaBelopp(await textbitar({ page, viewport: page.getViewport({ scale: 1.3 }) }));
  expect(rutor.map((r) => r.ore)).toEqual([60000, 40000, 30000, 130000]);

  const inst = installningar({ bruksavgifter: ['a', 'b'].map((familj) => ({ familj, manadsbelopp: 1, from: '2026-01' })) });
  const f = { ...tomtFormular('2026-03-01'), leverantor: 'Sopbolaget', from: '2026-01-01', tom: '2026-12-31' };
  laggTillRad(f, inst);
  for (const r of f.rader) Object.assign(r, { kategori: 'sopor', skattekoppling: 'medlemsverksamhet' });
  let falt: Beloppsfalt | null = 'total';
  for (const i of [3, 0, 1, 2]) {
    const { x, y, width, height, ore } = rutor[i]!;
    expect(beloppVid(rutor, x + width / 2, y + height / 2)!.ore).toBe(ore);
    falt = fyllFalt(f, falt!, ore);
  }
  expect(falt).toBeNull();
  expect(tolkaFormular(f, { id: 'sopor', underlag: [] }).kostnad).toEqual(sopfakturan);
  await pdf.loadingTask.destroy();
});
