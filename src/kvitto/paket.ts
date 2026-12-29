import { tolkaBelopp } from '../core/belopp.ts';
import { slug } from '../core/id.ts';
import { Kvitto, skrivKvittotext } from '../core/kvitto.ts';
import { beskrivFel } from '../core/mapp.ts';

export type Kvittoformular = { betaldAv: string; belopp: string; datum: string; kategori: string; leverantor: string; notering: string };
export type Bilaga = { fil: File; sha256: string };

export type Paket = { namn: string; filer: File[] };

/**
 * The attached files, unchanged but renamed, and a text file about them. Synchronous, since the
 * share sheet may only be opened directly from a tap. Throws with what is missing.
 */
export function byggPaket(f: Kvittoformular, bilagor: Bilaga[]): Paket {
  const belopp = tolkaBelopp(f.belopp);
  if (belopp === null) throw new Error('Skriv beloppet i kronor, till exempel 612,50');
  // Every phone names its photos alike, so the name says whose receipt it is.
  const namn = `kvitto-${f.datum}-${slug(f.betaldAv)}-${belopp}`;
  const filer = bilagor.map(({ fil }, i) => {
    const andelse = /\.[a-z0-9]+$/i.exec(fil.name)?.[0].toLowerCase() ?? '';
    return new File([fil], `${namn}${i ? `-${i + 1}` : ''}${andelse}`, { type: fil.type, lastModified: fil.lastModified });
  });
  const svar = Kvitto.safeParse({
    format: 'torpkassa-kvitto',
    version: 1,
    ...f,
    belopp,
    filer: filer.map((fil, i) => ({ namn: fil.name, sha256: bilagor[i]!.sha256 })),
  });
  if (!svar.success) throw new Error(beskrivFel(svar.error).map((r) => r.replace(/^\w+: /, '')).join('\n'));
  return { namn, filer: [...filer, new File([skrivKvittotext(svar.data)], `${namn}.txt`, { type: 'text/plain' })] };
}
