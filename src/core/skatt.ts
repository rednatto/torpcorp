import { arAv } from './datum.ts';
import { arUtlagg, foreMoms } from './kontroll.ts';
import { Skattekoppling, type Data, type Kostnad, type Ore } from './schema.ts';
import { summera, type Summa } from './summa.ts';

type Momsdelad = { skattekoppling: Skattekoppling; foreMoms: Ore; moms: Ore; total: Summa };

export type Skatt = {
  avgifter: { medlemsavgift: Summa; bruksavgift: Summa; insats: Summa };
  utlagg: Summa;
  kostnader: (Momsdelad & { kategori: string })[];
  intakter: Momsdelad[];
  fastighetsavgift: Summa;
  /** Income before moms, except income from the member activity. */
  forsaljning: Ore;
};

/** Undecided posts first. */
export const SKATTEORDNING: readonly Skattekoppling[] = ['oklart', 'medlemsverksamhet', 'skog'];

export const MOMSGRANS: Ore = 120_000_00;
const VARNA_FRAN: Ore = 96_000_00;
export const naraMomsgransen = (forsaljning: Ore): boolean => forsaljning >= VARNA_FRAN;

const summaAv = <T>(rader: T[], belopp: (rad: T) => Ore) => rader.reduce((s, r) => s + belopp(r), 0);

/** Full amounts on the date paid. Estimates are left out; own outlays are recorded gross. */
export function skattUnderAr({ installningar, poster }: Data, ar: number): Skatt {
  const iAr = poster.filter((p) => arAv(p.datum) === ar);
  const inbetalningar = iAr.filter((p) => p.typ === 'inbetalning');
  const intakter = iAr.filter((p) => p.typ === 'intakt');
  const kostnader = iAr.filter((p): p is Kostnad => p.typ === 'kostnad' && !p.uppskattad);
  const delar = kostnader.flatMap((k) => k.delar.map((del) => ({ post: k.id, ...del })));

  const avSlag = (slag: string) =>
    summera(inbetalningar.filter((p) => p.slag === slag).map((p) => [p.id, p.belopp]));
  const momsdela = (skattekoppling: Skattekoppling, rader: { post: string; belopp: Ore; moms: Ore }[]) => ({
    skattekoppling,
    foreMoms: summaAv(rader, foreMoms),
    moms: summaAv(rader, (r) => r.moms),
    total: summera(rader.map((r) => [r.post, r.belopp])),
  });

  return {
    avgifter: {
      medlemsavgift: avSlag('medlemsavgift'),
      bruksavgift: avSlag('bruksavgift'),
      insats: avSlag('insats'),
    },
    utlagg: summera(kostnader.filter(arUtlagg).map((k) => [k.id, k.total])),
    kostnader: SKATTEORDNING.flatMap((koppling) =>
      installningar.kategorier.flatMap(({ id }) => {
        const rader = delar.filter((d) => d.skattekoppling === koppling && d.kategori === id);
        return rader.length ? [{ kategori: id, ...momsdela(koppling, rader) }] : [];
      }),
    ),
    intakter: SKATTEORDNING.flatMap((koppling) => {
      const rader = intakter.filter((i) => i.skattekoppling === koppling).map((i) => ({ post: i.id, ...i }));
      return rader.length ? [momsdela(koppling, rader)] : [];
    }),
    fastighetsavgift: summera(
      delar.filter((d) => d.kategori === 'fastighetsavgift').map((d) => [d.post, d.belopp]),
    ),
    forsaljning: summaAv(intakter.filter((i) => i.skattekoppling !== 'medlemsverksamhet'), foreMoms),
  };
}
