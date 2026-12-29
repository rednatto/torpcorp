import { lokaltDatum, manadAv } from '../core/datum.ts';
import { kontrollera } from '../core/kontroll.ts';
import {
  allaUnderlag, arPostfil, dataTillTexter, INSTALLNINGAR, postfil, sha256, tillJson, tolkaData, tolkaExport,
  underlagsfil, Datafel,
} from '../core/mapp.ts';
import type { Data, Datum, Installningar, Kostnad, Manad, Post, Underlag } from '../core/schema.ts';
import { kostnadsrubrik } from '../core/rubrik.ts';
import { medOvrigt, STANDARDKATEGORIER } from '../core/standardkategorier.ts';
import { packa, type Fil, type Filer } from '../core/zip.ts';
import { resultatfiler } from '../rapport/filer.ts';
import { slug } from '../core/id.ts';
import type { NyttUnderlag } from './inslapp.ts';
import { arDatafil, type Lagring } from './lagring.ts';
import type { Webblagring } from './webblagring.ts';

const fil = (text: string): Fil => ({ data: new TextEncoder().encode(text), andrad: Date.now() });
const textAv = (f: Fil): string => new TextDecoder().decode(f.data);
const arKalla = (sokvag: string) => sokvag === INSTALLNINGAR || arPostfil(sokvag);

export type Sammanfattning = { antal: number; senast: number | null };

const sammanfatta = (filer: Filer): Sammanfattning => {
  const tider = [...filer].filter(([n]) => arKalla(n)).map(([, f]) => f.andrad);
  return { antal: [...filer.keys()].filter(arPostfil).length, senast: tider.length ? Math.max(...tider) : null };
};

export const nyaInstallningar = (idag: Datum): Installningar => ({
  familjer: ['A', 'B', 'C'].map((x) => ({ id: x.toLowerCase(), namn: `Familj ${x}`, andel: 1 })),
  medlemmar: [],
  plan: [],
  bruksavgifter: [],
  kategorier: STANDARDKATEGORIER,
  ingaendeSaldo: { datum: `${idag.slice(0, 4)}-01-01`, belopp: 0 },
});

/** An opened data folder. Every change is saved before it is shown. */
export class Kassa {
  readonly lagring: Lagring;
  readonly idag: Datum = lokaltDatum(new Date());
  data = $state.raw<Data>()!;
  /** Changes since the last saved zip. Only used for the working copy in the browser. */
  osparat = $state(false);
  /** Problems that do not stop the work, such as a missing bill. */
  anmarkningar = $state.raw<string[]>([]);
  #ko: Promise<unknown> = Promise.resolve();
  #skrivnaResultat = new Map<string, string>();

  private constructor(lagring: Lagring) {
    this.lagring = lagring;
  }

  get manad(): Manad {
    return manadAv(this.idag);
  }

  /** Throws `Datafel` when a file cannot be read. */
  static async oppna(lagring: Lagring): Promise<Kassa> {
    const kassa = new Kassa(lagring);
    await kassa.#las();
    if (lagring.typ === 'webb') kassa.osparat = await (lagring as Webblagring).harOsparat();
    return kassa;
  }

  static async skapa(lagring: Lagring): Promise<Kassa> {
    await lagring.spara(new Map([[INSTALLNINGAR, fil(tillJson(nyaInstallningar(lokaltDatum(new Date()))))]]), []);
    return Kassa.oppna(lagring);
  }

  async #las(): Promise<void> {
    const kallor = await this.lagring.las(arKalla);
    this.data = tolkaData(new Map([...kallor].map(([n, f]) => [n, textAv(f)])));
    this.#skrivnaResultat.clear();
    const finns = new Set(await this.lagring.lista());
    this.anmarkningar = allaUnderlag(this.data)
      .filter((u) => !finns.has(underlagsfil(u.fil)))
      .map((u) => `Underlaget ${u.fil} saknas i mappen`);
  }

  /** One change at a time, so that two quick saves cannot mix. */
  #iTur<T>(gor: () => Promise<T>): Promise<T> {
    const svar = this.#ko.then(gor);
    this.#ko = svar.catch(() => {});
    return svar;
  }

  #andra(gor: (data: Data) => { data: Data; skriv: Filer; radera?: string[] }): Promise<void> {
    return this.#iTur(async () => {
      const { data, skriv, radera = [] } = gor(this.data);
      const fel = kontrollera(data);
      if (fel.length) throw new Datafel(fel.map((f) => f.text));
      tolkaData(dataTillTexter(data));
      await this.lagring.spara(skriv, radera);
      this.data = data;
      if (this.lagring.typ === 'webb') this.osparat = true;
      else await this.#skrivResultat();
    });
  }

  /** Keeps `resultat/` in the folder up to date, writing only what has changed. */
  async #skrivResultat(): Promise<void> {
    const nya = resultatfiler(this.data, this.manad);
    const andrade = [...nya].filter(([n, text]) => this.#skrivnaResultat.get(n) !== text);
    const inaktuella = (await this.lagring.lista()).filter((n) => n.startsWith('resultat/') && !nya.has(n));
    await this.lagring.spara(new Map(andrade.map(([n, text]) => [n, fil(text)])), inaktuella);
    this.#skrivnaResultat = nya;
  }

  sparaInstallningar(installningar: Installningar): Promise<void> {
    return this.#andra((data) => ({
      data: { ...data, installningar },
      skriv: new Map([[INSTALLNINGAR, fil(tillJson(installningar))]]),
    }));
  }

  sparaPost(post: Post, nyaUnderlag: NyttUnderlag[] = []): Promise<void> {
    return this.#andra((data) => {
      const skriv: Filer = new Map();
      let sparad = post;
      if (post.typ === 'kostnad' && nyaUnderlag.length) {
        const { underlag, filer } = namnge(post, nyaUnderlag, data);
        sparad = { ...post, underlag: [...post.underlag, ...underlag] };
        for (const [n, f] of filer) skriv.set(n, f);
      }
      skriv.set(postfil(sparad.id), fil(tillJson(sparad)));
      const poster = [...data.poster.filter((p) => p.id !== post.id), sparad];
      const installningar = medOvrigt(data.installningar, [sparad]);
      if (installningar !== data.installningar) skriv.set(INSTALLNINGAR, fil(tillJson(installningar)));
      return { data: { installningar, poster }, skriv, radera: overblivna(data, poster) };
    });
  }

  /** New posts without bills, saved together. */
  sparaPoster(nya: Post[]): Promise<void> {
    return this.#andra((data) => ({
      data: { ...data, poster: [...data.poster, ...nya] },
      skriv: new Map(nya.map((p) => [postfil(p.id), fil(tillJson(p))])),
    }));
  }

  raderaPost(id: string): Promise<void> {
    return this.#andra((data) => {
      const poster = data.poster.filter((p) => p.id !== id);
      return { data: { ...data, poster }, skriv: new Map(), radera: [postfil(id), ...overblivna(data, poster)] };
    });
  }

  async underlag(namn: string): Promise<Fil['data'] | null> {
    const sokvag = underlagsfil(namn);
    return (await this.lagring.las((s) => s === sokvag)).get(sokvag)?.data ?? null;
  }

  /** Posts that already have this very file as their bill. */
  dubbletter(summa: string, utomId?: string): Kostnad[] {
    return this.data.poster.filter(
      (p): p is Kostnad => p.typ === 'kostnad' && p.id !== utomId && p.underlag.some((u) => u.sha256 === summa),
    );
  }

  sammanfattning = async (): Promise<Sammanfattning> => sammanfatta(await this.lagring.las(arKalla));

  /** The whole data folder with fresh results, and what is wrong with it if it could not be imported again. */
  exportera(): Promise<{ zip: Uint8Array<ArrayBuffer>; fel: string[] }> {
    return this.#iTur(async () => {
      const filer = await this.lagring.las((s) => arKalla(s) || s.startsWith('underlag/'));
      let fel: string[] = [];
      try {
        await tolkaExport(filer);
      } catch (e) {
        if (!(e instanceof Datafel)) throw e;
        fel = e.fel;
      }
      for (const [n, text] of resultatfiler(this.data, this.manad)) filer.set(n, fil(text));
      return { zip: packa(filer), fel };
    });
  }

  async zipSparad(): Promise<void> {
    if (this.lagring.typ !== 'webb') return;
    await (this.lagring as Webblagring).zipSparad();
    this.osparat = false;
  }

  ersatt(export_: Importforslag): Promise<void> {
    return this.#iTur(async () => {
      await this.lagring.ersatt(export_.filer);
      await this.#las();
      this.osparat = false;
      if (this.lagring.typ === 'mapp') await this.#skrivResultat();
    });
  }
}

export type Importforslag = { filer: Filer; sammanfattning: Sammanfattning };

/** Validates a full export without changing anything. Throws `Datafel`. */
export async function granskaExport(export_: Filer): Promise<Importforslag> {
  const { filer } = await tolkaExport(export_);
  const egna = new Map([...filer].filter(([n]) => arDatafil(n) && !n.startsWith('resultat/')));
  return { filer: egna, sammanfattning: sammanfatta(egna) };
}

/** Gives new bills readable file names, and reuses the file when the same bill is already saved. */
function namnge(post: Kostnad, nya: NyttUnderlag[], data: Data): { underlag: Underlag[]; filer: Filer } {
  const sparade = new Map(allaUnderlag(data).map((u) => [u.sha256, u.fil]));
  const filer: Filer = new Map();
  const underlag = nya.map((n): Underlag => {
    const fanns = sparade.get(n.sha256);
    if (fanns) return { fil: fanns, sha256: n.sha256 };
    const andelse = n.namn.split('.').at(-1)!.toLowerCase();
    const namn = `${post.datum}-${slug(post.leverantor || kostnadsrubrik(post))}-${n.sha256.slice(0, 8)}.${andelse}`;
    filer.set(underlagsfil(namn), { data: n.data, andrad: Date.now() });
    return { fil: namn, sha256: n.sha256 };
  });
  return { underlag, filer };
}

/** Bills that no post points at any longer. */
function overblivna(fore: Data, poster: Post[]): string[] {
  const kvar = new Set(allaUnderlag({ ...fore, poster }).map((u) => u.fil));
  return [...new Set(allaUnderlag(fore).map((u) => u.fil))].filter((f) => !kvar.has(f)).map(underlagsfil);
}

export const laggTillSumma = async (namn: string, data: Fil['data']): Promise<NyttUnderlag> => ({
  namn,
  data,
  sha256: await sha256(data),
});
