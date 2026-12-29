import { expect, test } from 'vitest';
import { familjetabellen } from '../core/fixturer.ts';
import { skrivKvittotext, type Kvitto } from '../core/kvitto.ts';
import { dataTillTexter, sha256 } from '../core/mapp.ts';
import { packa, type Filer } from '../core/zip.ts';
import { sorteraInslapp } from './inslapp.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
const fil = (namn: string, innehall: string) => ({ namn, data: bytes(innehall) });
const zip = (namn: string, filer: { namn: string; data: Uint8Array<ArrayBuffer> }[]) => ({
  namn,
  data: packa(new Map(filer.map((f) => [f.namn, { data: f.data, andrad: Date.now() }])) as Filer),
});

async function kvitto(namn: string, bild: string, betaldAv = 'Anna'): Promise<Kvitto> {
  return {
    format: 'torpkassa-kvitto', version: 1, betaldAv, belopp: 100, datum: '2026-07-14', kategori: '', leverantor: '', notering: '',
    filer: [{ namn, sha256: await sha256(bytes(bild)) }],
  };
}
const underlag = async (...filer: Parameters<typeof sorteraInslapp>[0]) => {
  const svar = await sorteraInslapp(filer);
  if (svar.typ !== 'underlag') throw new Error('Var en export');
  return svar;
};

test('receipts find their photo even when the mail app has renamed it', async () => {
  const [a, b] = [await kvitto('a.jpg', 'A', 'Anna'), await kvitto('b.jpg', 'B', 'Bo')];
  const { inkomna, fel } = await underlag(
    fil('a.txt', skrivKvittotext(a)), fil('b.txt', skrivKvittotext(b)), fil('image-1.jpg', 'B'), fil('image.jpg', 'A'),
  );
  expect(fel).toEqual([]);
  expect(inkomna.map((i) => [i.kvitto!.betaldAv, i.underlag[0]!.namn])).toEqual([['Anna', 'image.jpg'], ['Bo', 'image-1.jpg']]);
});

test('a shrunken photo is paired when it is the only one', async () => {
  const text = fil('k.txt', skrivKvittotext(await kvitto('stor.jpg', 'stor')));
  expect((await underlag(text, fil('liten.jpg', 'liten'))).inkomna[0]!.underlag[0]!.namn).toBe('liten.jpg');
  expect((await underlag(text)).inkomna[0]!.saknade).toEqual(['stor.jpg']);
});

test('a zip from Kvitto works like loose files, and a bare PDF is a bill of its own', async () => {
  const k = await kvitto('a.jpg', 'A');
  const { inkomna } = await underlag(zip('kvitto.zip', [fil('k.txt', skrivKvittotext(k)), fil('a.jpg', 'A')]), fil('el.PDF', 'E'));
  expect(inkomna.map((i) => [i.kvitto?.betaldAv, i.underlag.map((u) => u.namn)])).toEqual([['Anna', ['a.jpg']], [undefined, ['el.PDF']]]);
});

test('a full export is never taken for a receipt', async () => {
  const export_ = zip('allt.zip', [...dataTillTexter(familjetabellen)].map(([n, t]) => fil(n, t)));
  expect((await sorteraInslapp([export_])).typ).toBe('export');
  const { inkomna, fel } = await underlag(export_, fil('a.pdf', 'A'));
  expect(inkomna).toHaveLength(1);
  expect(fel[0]).toContain('hel export');
});

test('other files are refused by name', async () => {
  expect((await underlag(fil('brev.docx', 'x'), fil('trasig.zip', 'x'), fil('annat.txt', 'x'))).fel).toHaveLength(3);
});
