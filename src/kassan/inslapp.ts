import { tolkaKvittotext, type Kvitto } from '../core/kvitto.ts';
import { arFullExport, sha256 } from '../core/mapp.ts';
import { packaUpp, type Fil, type Filer } from '../core/zip.ts';

export type NyttUnderlag = { namn: string; data: Fil['data']; sha256: string };

/** A bill waiting to be registered. */
export type Inkommen = { kvitto: Kvitto | null; underlag: NyttUnderlag[]; saknade: string[] };

export type Inslapp =
  | { typ: 'export'; filer: Filer }
  | { typ: 'underlag'; inkomna: Inkommen[]; fel: string[] };

const UNDERLAG = /\.(pdf|jpe?g|png|webp|gif|heic|heif)$/i;
const filnamn = (sokvag: string) => sokvag.split('/').at(-1)!;

/** Sorts dropped files into a full export, or receipts and bare bills. */
export async function sorteraInslapp(slappta: { namn: string; data: Fil['data'] }[]): Promise<Inslapp> {
  const fel: string[] = [];
  const losa: { namn: string; data: Fil['data'] }[] = [];
  for (const fil of slappta) {
    if (!/\.zip$/i.test(fil.namn)) {
      losa.push(fil);
      continue;
    }
    try {
      const innehall = packaUpp(fil.data);
      if (arFullExport(innehall)) {
        if (slappta.length === 1) return { typ: 'export', filer: innehall };
        fel.push(`${fil.namn} är en hel export. Importera den för sig.`);
      } else {
        for (const [namn, { data }] of innehall) losa.push({ namn: filnamn(namn), data });
      }
    } catch (e) {
      fel.push(`${fil.namn}: ${(e as Error).message}`);
    }
  }

  const kvitton: Kvitto[] = [];
  const kvar = new Set<NyttUnderlag>();
  for (const { namn, data } of losa) {
    const kvitto = /\.txt$/i.test(namn) ? tolkaKvittotext(new TextDecoder().decode(data)) : null;
    if (kvitto) kvitton.push(kvitto);
    else if (UNDERLAG.test(namn)) kvar.add({ namn, data, sha256: await sha256(data) });
    else fel.push(`${namn} är varken ett kvitto från Kvitto, en PDF eller en bild`);
  }

  // Mail apps may rename files or shrink photos, so hash first, then name, then the only one left.
  const inkomna: Inkommen[] = kvitton.map((kvitto) => ({ kvitto, underlag: [], saknade: kvitto.filer.map((f) => f.namn) }));
  const para = (passar: (fil: NyttUnderlag, onskad: Kvitto['filer'][number]) => boolean) => {
    for (const post of inkomna) {
      for (const onskad of post.kvitto!.filer) {
        if (!post.saknade.includes(onskad.namn)) continue;
        const traff = [...kvar].find((fil) => passar(fil, onskad));
        if (!traff) continue;
        post.underlag.push(traff);
        post.saknade = post.saknade.filter((n) => n !== onskad.namn);
        kvar.delete(traff);
      }
    }
  };
  para((fil, onskad) => fil.sha256 === onskad.sha256);
  para((fil, onskad) => fil.namn === onskad.namn);
  if (kvar.size === 1 && inkomna.flatMap((p) => p.saknade).length === 1) para(() => true);

  for (const fil of kvar) inkomna.push({ kvitto: null, underlag: [fil], saknade: [] });
  return { typ: 'underlag', inkomna, fel };
}
