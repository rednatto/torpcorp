import type { Fil } from '../core/zip.ts';

/** `filer` is the working copy by path; `minne` holds the chosen folder and the unsaved flag. */
type Butik = 'filer' | 'minne';

let oppen: Promise<IDBDatabase> | undefined;

const oppna = (): Promise<IDBDatabase> =>
  (oppen ??= new Promise((klar, fel) => {
    const begaran = indexedDB.open('torpkassa', 1);
    begaran.onupgradeneeded = () => {
      begaran.result.createObjectStore('filer');
      begaran.result.createObjectStore('minne');
    };
    begaran.onsuccess = () => klar(begaran.result);
    begaran.onerror = () => fel(begaran.error);
  }));

/** Runs everything in one transaction: all of it is saved, or nothing. */
export async function transaktion(gor: (butik: (namn: Butik) => IDBObjectStore) => void): Promise<void> {
  const tx = (await oppna()).transaction(['filer', 'minne'], 'readwrite', { durability: 'strict' });
  return new Promise((klar, fel) => {
    tx.oncomplete = () => klar();
    tx.onabort = () => fel(tx.error);
    gor((namn) => tx.objectStore(namn));
  });
}

const las = async <T>(namn: Butik, gor: (butik: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const begaran = gor((await oppna()).transaction(namn).objectStore(namn));
  return new Promise((klar, fel) => {
    begaran.onsuccess = () => klar(begaran.result);
    begaran.onerror = () => fel(begaran.error);
  });
};

export const sokvagar = () => las('filer', (b) => b.getAllKeys()) as Promise<string[]>;
export const lasFil = (sokvag: string) => las('filer', (b) => b.get(sokvag)) as Promise<Fil | undefined>;
export const minns = <T>(nyckel: string) => las('minne', (b) => b.get(nyckel)) as Promise<T | undefined>;
export const spara = (nyckel: string, varde: unknown) => transaktion((b) => void b('minne').put(varde, nyckel));
