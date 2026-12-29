import { packa, packaUpp, type Filer } from '../core/zip.ts';
import { arDatafil, skrivordning, type Lagring } from './lagring.ts';

const PAGAENDE = 'import-pagaende.zip';

/** The data folder on disk, through the File System Access API. */
export class Mapplagring implements Lagring {
  readonly typ = 'mapp';
  readonly namn: string;
  readonly rot: FileSystemDirectoryHandle;

  constructor(rot: FileSystemDirectoryHandle) {
    this.rot = rot;
    this.namn = rot.name;
  }

  /** Finishes an import that was interrupted. */
  async aterstall(): Promise<void> {
    const fil = await this.#lasOm(PAGAENDE);
    if (!fil) return;
    if (fil.size > 0) await this.#byt(packaUpp(new Uint8Array(await fil.arrayBuffer())));
    await this.rot.removeEntry(PAGAENDE);
  }

  async lista(): Promise<string[]> {
    const sokvagar: string[] = [];
    for await (const [namn, handtag] of this.rot.entries()) {
      if (handtag.kind === 'file') sokvagar.push(namn);
      else for await (const [fil, h] of handtag.entries()) if (h.kind === 'file') sokvagar.push(`${namn}/${fil}`);
    }
    return sokvagar.filter(arDatafil).toSorted();
  }

  async las(vilka: (sokvag: string) => boolean): Promise<Filer> {
    const filer: Filer = new Map();
    for (const sokvag of (await this.lista()).filter(vilka)) {
      const fil = await this.#lasOm(sokvag);
      // A new file exists empty until its first write is complete, so an empty one was never saved.
      if (fil?.size) filer.set(sokvag, { data: new Uint8Array(await fil.arrayBuffer()), andrad: fil.lastModified });
    }
    return filer;
  }

  async spara(skriv: Filer, radera: string[]): Promise<void> {
    for (const sokvag of skrivordning(skriv.keys())) await this.#skriv(sokvag, skriv.get(sokvag)!.data);
    // Posts go before the bills they point at.
    for (const sokvag of skrivordning(radera).toReversed()) await this.#radera(sokvag);
  }

  async ersatt(filer: Filer): Promise<void> {
    await this.#skriv(PAGAENDE, packa(filer));
    await this.#byt(filer);
    await this.rot.removeEntry(PAGAENDE);
  }

  async #byt(filer: Filer): Promise<void> {
    const gamla = await this.lista();
    await this.spara(filer, gamla.filter((s) => !filer.has(s)));
  }

  async #plats(sokvag: string, skapa: boolean): Promise<[FileSystemDirectoryHandle, string]> {
    const delar = sokvag.split('/');
    const namn = delar.pop()!;
    let mapp = this.rot;
    for (const del of delar) mapp = await mapp.getDirectoryHandle(del, { create: skapa });
    return [mapp, namn];
  }

  async #lasOm(sokvag: string): Promise<File | null> {
    try {
      const [mapp, namn] = await this.#plats(sokvag, false);
      return await (await mapp.getFileHandle(namn)).getFile();
    } catch (e) {
      if ((e as DOMException).name === 'NotFoundError') return null;
      throw e;
    }
  }

  /** The browser writes to a swap file and puts it in place on `close`, so the old file is whole until then. */
  async #skriv(sokvag: string, data: Uint8Array<ArrayBuffer>): Promise<void> {
    const [mapp, namn] = await this.#plats(sokvag, true);
    const strom = await (await mapp.getFileHandle(namn, { create: true })).createWritable();
    try {
      await strom.write(data);
      await strom.close();
    } catch (e) {
      await strom.abort().catch(() => {});
      throw e;
    }
  }

  async #radera(sokvag: string): Promise<void> {
    try {
      const [mapp, namn] = await this.#plats(sokvag, false);
      await mapp.removeEntry(namn);
    } catch (e) {
      if ((e as DOMException).name !== 'NotFoundError') throw e;
    }
  }
}
