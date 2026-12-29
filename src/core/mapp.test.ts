import { describe, expect, test } from 'vitest';
import { familjetabellen, installningar, kostnad, del } from './fixturer.ts';
import { Datafel, dataTillTexter, sha256, tolkaData, tolkaExport } from './mapp.ts';
import type { Data } from './schema.ts';
import { packa, packaUpp, type Filer } from './zip.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
const andrad = new Date(2026, 5, 7, 8, 9, 10).getTime();

async function exportera(data: Data, underlag: Record<string, string> = {}): Promise<Filer> {
  const filer: Filer = new Map();
  for (const [n, t] of dataTillTexter(data)) filer.set(n, { data: bytes(t), andrad });
  for (const [n, t] of Object.entries(underlag)) filer.set(`underlag/${n}`, { data: bytes(t), andrad });
  return filer;
}

const medUnderlag = async (): Promise<Data> => ({
  installningar: installningar(),
  poster: [kostnad('x', [del(100)], { underlag: [{ fil: 'x.pdf', sha256: await sha256(bytes('faktura')) }] })],
});

describe('data folder', () => {
  test('data survives being written and read', () => {
    expect(tolkaData(dataTillTexter(familjetabellen))).toEqual(familjetabellen);
  });

  test('reports every broken file at once', () => {
    const texter = dataTillTexter(familjetabellen);
    texter.set('poster/el.json', '{');
    texter.set('poster/fel-namn.json', texter.get('poster/forsakring.json')!);
    try {
      tolkaData(texter);
      expect.unreachable();
    } catch (fel) {
      expect((fel as Datafel).fel).toEqual([
        'poster/el.json: filen är inte giltig JSON',
        'poster/fel-namn.json: filnamnet stämmer inte med id forsakring',
      ]);
    }
  });
});

describe('zip', () => {
  test('contents and modification times survive', async () => {
    const filer = await exportera(await medUnderlag(), { 'x.pdf': 'faktura' });
    expect(packaUpp(packa(filer))).toEqual(new Map([...filer].toSorted(([a], [b]) => (a < b ? -1 : 1))));
  });

  test('damage is detected', async () => {
    const zip = packa(await exportera(await medUnderlag(), { 'x.pdf': 'faktura' }));
    const text = new TextDecoder('latin1').decode(zip);
    zip[text.indexOf('faktura')]! ^= 1;
    expect(() => packaUpp(zip)).toThrow(/x\.pdf/);
    expect(() => packaUpp(zip.subarray(0, zip.length - 30))).toThrow();
    expect(() => packaUpp(bytes('inte en zip'))).toThrow();
  });
});

describe('full export', () => {
  test('is accepted inside an outer folder', async () => {
    const data = await medUnderlag();
    const filer = new Map([...(await exportera(data, { 'x.pdf': 'faktura' }))].map(([n, f]) => [`torp-data/${n}`, f]));
    const svar = await tolkaExport(filer);
    expect(svar.data).toEqual(data);
    expect(svar.filer.has('underlag/x.pdf')).toBe(true);
  });

  test('is rejected when a bill is missing or changed', async () => {
    const data = await medUnderlag();
    await expect(tolkaExport(await exportera(data))).rejects.toThrow('saknas');
    await expect(tolkaExport(await exportera(data, { 'x.pdf': 'annan' }))).rejects.toThrow('inte samma fil');
  });
});
