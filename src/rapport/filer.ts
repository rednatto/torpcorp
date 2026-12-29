import { arMedData, berakna } from '../core/berakna.ts';
import { LASMIG, tillJson } from '../core/mapp.ts';
import type { Data, Manad } from '../core/schema.ts';
import { LASMIG_TEXT } from './lasmig.ts';
import { rapport } from './rapport.ts';

/** Everything in the data folder that can be regenerated from the posts and settings. */
export function resultatfiler(data: Data, nuvarandeManad: Manad): Map<string, string> {
  const filer = new Map([[LASMIG, LASMIG_TEXT]]);
  for (const ar of arMedData(data, nuvarandeManad)) {
    const resultat = berakna(data, ar, nuvarandeManad);
    filer.set(`resultat/${ar}.json`, tillJson(resultat));
    filer.set(`resultat/${ar}.html`, rapport(data, resultat, { underlagslankar: true }));
  }
  return filer;
}
