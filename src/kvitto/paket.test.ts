import { expect, test } from 'vitest';
import { installningar } from '../core/fixturer.ts';
import { sha256 } from '../core/mapp.ts';
import { packa } from '../core/zip.ts';
import { formularFranKvitto, tolkaFormular } from '../kassan/formular.ts';
import { sorteraInslapp } from '../kassan/inslapp.ts';
import { byggPaket, type Bilaga, type Kvittoformular } from './paket.ts';

const formular: Kvittoformular = { betaldAv: 'A 1', belopp: '612,50', datum: '2026-07-14', kategori: 'Drivmedel', leverantor: 'Macken', notering: 'Bensin till röjsågen' };

async function bilaga(namn: string, innehall: string): Promise<Bilaga> {
  const data = new TextEncoder().encode(innehall);
  return { fil: new File([data], namn, { type: 'image/heic' }), sha256: await sha256(data) };
}
const bytes = async (f: File) => new Uint8Array(await f.arrayBuffer());

test('the original is kept byte for byte, under a name of its own', async () => {
  const { filer } = byggPaket(formular, [await bilaga('IMG_0001.HEIC', 'foto')]);
  expect(filer.map((f) => f.name)).toEqual(['kvitto-2026-07-14-a-1-61250.heic', 'kvitto-2026-07-14-a-1-61250.txt']);
  expect(await filer[0]!.text()).toBe('foto');
});

test('says what is missing', () => {
  expect(() => byggPaket({ ...formular, belopp: '' }, [])).toThrow('Skriv beloppet');
  expect(() => byggPaket({ ...formular, betaldAv: ' ' }, [])).toThrow('Skriv vem som har betalat');
});

test.each(['loose files', 'a zip'])('%s can be imported into Kassan without edits', async (satt) => {
  const { filer } = byggPaket(formular, [await bilaga('image.heic', 'foto')]);
  const losa = await Promise.all(filer.map(async (f) => ({ namn: f.name, data: await bytes(f) })));
  const zip = packa(new Map(losa.map((f) => [f.namn, { data: f.data, andrad: Date.now() }])));
  const svar = await sorteraInslapp(satt === 'a zip' ? [{ namn: 'kvitto.zip', data: zip }] : losa);
  if (svar.typ !== 'underlag') throw new Error('Var en export');
  expect(svar.fel).toEqual([]);
  expect(svar.inkomna).toHaveLength(1);
  const [inkommen] = svar.inkomna;
  expect(inkommen!.underlag).toHaveLength(1);
  const f = formularFranKvitto(inkommen!.kvitto!, { installningar: installningar(), poster: [] });
  expect(tolkaFormular(f, { id: 'x', underlag: [] }).kostnad).toMatchObject({
    leverantor: 'Macken',
    notering: 'Bensin till röjsågen',
    total: 61250,
    betaldAv: { medlem: 'a1' },
    delar: [{ kategori: 'drivmedel' }],
  });
});
