import { describe, expect, test } from 'vitest';
import { packa, type Filer } from '../core/zip.ts';
import { Mapplagring } from './mapplagring.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
const filer = (innehall: Record<string, string>): Filer =>
  new Map(Object.entries(innehall).map(([n, t]) => [n, { data: bytes(t), andrad: 0 }]));

const saknas = () => new DOMException('saknas', 'NotFoundError');

/** An in-memory folder that behaves like the browser's: files change only when the stream closes. */
class Mapp {
  readonly kind = 'directory';
  readonly name = 'torp-data';
  readonly barn = new Map<string, Mapp | { kind: 'file'; data: Uint8Array }>();
  readonly avbrott: { efter: number };
  constructor(avbrott = { efter: Infinity }) {
    this.avbrott = avbrott;
  }
  async *entries() {
    yield* this.barn.entries();
  }
  async getDirectoryHandle(namn: string, { create = false } = {}) {
    if (!this.barn.has(namn) && create) this.barn.set(namn, new Mapp(this.avbrott));
    const m = this.barn.get(namn);
    if (!(m instanceof Mapp)) throw saknas();
    return m;
  }
  async getFileHandle(namn: string, { create = false } = {}) {
    if (!this.barn.has(namn) && create) this.barn.set(namn, { kind: 'file', data: new Uint8Array() });
    const fil = this.barn.get(namn);
    if (!fil || fil instanceof Mapp) throw saknas();
    return {
      getFile: async () => new File([fil.data as Uint8Array<ArrayBuffer>], namn, { lastModified: 1 }),
      createWritable: async () => {
        let vantar = new Uint8Array();
        return {
          write: async (data: Uint8Array<ArrayBuffer>) => void (vantar = data),
          close: async () => {
            if (this.avbrott.efter-- <= 0) throw new Error('avbrott');
            fil.data = vantar;
          },
          abort: async () => {},
        };
      },
    };
  }
  async removeEntry(namn: string) {
    if (this.avbrott.efter <= 0) throw new Error('avbrott');
    if (!this.barn.delete(namn)) throw saknas();
  }
}

const oppna = (m: Mapp) => new Mapplagring(m as unknown as FileSystemDirectoryHandle);
async function innehall(m: Mapp): Promise<Record<string, string>> {
  const allt = await oppna(m).las(() => true);
  return Object.fromEntries([...allt].map(([n, f]) => [n, new TextDecoder().decode(f.data)]));
}

const FORE = { 'installningar.json': 'gammal', 'poster/a.json': 'A', 'underlag/a.pdf': 'pdf' };

async function mappMed(start: Record<string, string>): Promise<Mapp> {
  const m = new Mapp();
  await oppna(m).spara(filer(start), []);
  return m;
}

describe('folder', () => {
  test('writes, lists and deletes', async () => {
    const m = await mappMed(FORE);
    expect(await innehall(m)).toEqual(FORE);
    await oppna(m).spara(filer({ 'poster/b.json': 'B' }), ['poster/a.json', 'finns/inte']);
    expect(await oppna(m).lista()).toEqual(['installningar.json', 'poster/b.json', 'underlag/a.pdf']);
  });

  test('an interrupted save leaves whole files, wherever it stops', async () => {
    for (let efter = 0; efter < 3; efter++) {
      const m = await mappMed(FORE);
      m.avbrott.efter = efter;
      const nya = { 'poster/ny.json': 'NY', 'underlag/ny.pdf': 'PDF', 'installningar.json': 'ny' };
      await expect(oppna(m).spara(filer(nya), [])).rejects.toThrow('avbrott');
      const efterat = await innehall(m);
      for (const [namn, text] of Object.entries(efterat)) {
        expect([FORE[namn as keyof typeof FORE], nya[namn as keyof typeof nya]]).toContain(text);
      }
      // A post is never there without its bill.
      if (efterat['poster/ny.json']) expect(efterat['underlag/ny.pdf']).toBe('PDF');
    }
  });

  test('an interrupted import is finished when the folder is opened again', async () => {
    const nya = { 'installningar.json': 'ny', 'poster/b.json': 'B', 'underlag/b.pdf': 'pdf b' };
    for (let efter = 0; efter < 5; efter++) {
      const m = await mappMed(FORE);
      m.avbrott.efter = efter;
      await oppna(m).ersatt(filer(nya)).catch(() => {});
      m.avbrott.efter = Infinity;
      await oppna(m).aterstall();
      expect(await innehall(m)).toEqual(efter === 0 ? FORE : nya);
      expect(m.barn.has('import-pagaende.zip')).toBe(false);
    }
  });

  test("other files in the folder are neither listed nor removed by an import", async () => {
    const m = await mappMed(FORE);
    m.barn.set('anteckningar.txt', { kind: 'file', data: bytes('mina') });
    m.barn.set('.DS_Store', { kind: 'file', data: bytes('x') });
    await oppna(m).ersatt(filer({ 'installningar.json': 'ny' }));
    expect([...m.barn.keys()]).toEqual(expect.arrayContaining(['anteckningar.txt', '.DS_Store']));
    expect(await innehall(m)).toEqual({ 'installningar.json': 'ny' });
    expect(packa(await oppna(m).las(() => true)).length).toBeGreaterThan(0);
  });
});
