import type { Filer } from '../core/zip.ts';

/** Where the data folder lives: a real folder, or a working copy in the browser. */
export interface Lagring {
  readonly typ: 'mapp' | 'webb';
  readonly namn: string;
  /** Everything in the data folder except hidden and unfinished files. */
  las(vilka: (sokvag: string) => boolean): Promise<Filer>;
  lista(): Promise<string[]>;
  /** Writes, then deletes. No file is ever seen half-written. */
  spara(skriv: Filer, radera: string[]): Promise<void>;
  /** Replaces the whole data folder. If interrupted, it is finished the next time it is opened. */
  ersatt(filer: Filer): Promise<void>;
}

/** The parts of the folder that belong to the app. Anything else there is left alone. */
export const arDatafil = (sokvag: string): boolean =>
  /^(installningar\.json|README\.md|(poster|underlag|resultat)\/[^/]+)$/.test(sokvag) &&
  !/(^|\/)\.|\.crswap$/.test(sokvag);

/** Bills and settings before the posts that point at them, and computed files last. */
const TURORDNING = ['underlag/', 'installningar.json', 'poster/'];
export function skrivordning(sokvagar: Iterable<string>): string[] {
  const plats = (s: string) => {
    const i = TURORDNING.findIndex((t) => s.startsWith(t));
    return i < 0 ? TURORDNING.length : i;
  };
  return [...sokvagar].toSorted((a, b) => plats(a) - plats(b));
}
