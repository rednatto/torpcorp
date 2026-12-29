import type { Filer } from '../core/zip.ts';
import { lasFil, minns, sokvagar, spara, transaktion } from './databas.ts';
import type { Lagring } from './lagring.ts';

const OSPARAT = 'osparat';

/** A working copy in IndexedDB, for browsers that cannot open a folder. The zip is what counts. */
export class Webblagring implements Lagring {
  readonly typ = 'webb';
  readonly namn = 'Arbetskopia i webbläsaren';

  lista = sokvagar;

  async las(vilka: (sokvag: string) => boolean): Promise<Filer> {
    const filer: Filer = new Map();
    for (const sokvag of (await sokvagar()).filter(vilka)) filer.set(sokvag, (await lasFil(sokvag))!);
    return filer;
  }

  spara(skriv: Filer, radera: string[]): Promise<void> {
    return transaktion((butik) => {
      for (const [sokvag, fil] of skriv) butik('filer').put(fil, sokvag);
      for (const sokvag of radera) butik('filer').delete(sokvag);
      butik('minne').put(true, OSPARAT);
    });
  }

  ersatt(filer: Filer): Promise<void> {
    return transaktion((butik) => {
      butik('filer').clear();
      for (const [sokvag, fil] of filer) butik('filer').put(fil, sokvag);
      butik('minne').put(false, OSPARAT);
    });
  }

  /** Whether there are changes since the last saved or opened zip. */
  harOsparat = async (): Promise<boolean> => (await minns<boolean>(OSPARAT)) ?? false;
  zipSparad = (): Promise<void> => spara(OSPARAT, false);
}
