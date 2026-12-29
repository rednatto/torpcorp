import type { Data, Inbetalning, Installningar, Intakt, Kostnad } from './schema.ts';

export const kr = (kronor: number) => Math.round(kronor * 100);

const medlemmar = (familj: string, antal: number) =>
  Array.from({ length: antal }, (_, i) => ({
    id: `${familj}${i + 1}`,
    namn: `${familj.toUpperCase()} ${i + 1}`,
    familj,
  }));

export const installningar = (andringar: Partial<Installningar> = {}): Installningar => ({
  familjer: [
    { id: 'a', namn: 'Familj A', andel: 1 },
    { id: 'b', namn: 'Familj B', andel: 1 },
    { id: 'c', namn: 'Familj C', andel: 1 },
  ],
  medlemmar: [...medlemmar('a', 4), ...medlemmar('b', 4), ...medlemmar('c', 3)],
  plan: [],
  bruksavgifter: [],
  kategorier: [
    { id: 'sopor', namn: 'Sopor' },
    { id: 'forsakring', namn: 'Försäkring' },
    { id: 'drivmedel', namn: 'Drivmedel' },
    { id: 'underhall', namn: 'Underhåll' },
    { id: 'fastighetsavgift', namn: 'Fastighetsavgift' },
  ],
  ingaendeSaldo: { datum: '2026-01-01', belopp: 0 },
  ...andringar,
});

type Del = Kostnad['delar'][number];

export const del = (belopp: number, andringar: Partial<Del> = {}): Del => ({
  belopp,
  moms: 0,
  kategori: 'forsakring',
  fallerPa: 'alla',
  lopande: true,
  skattekoppling: 'medlemsverksamhet',
  ...andringar,
});

export const kostnad = (id: string, delar: Del[], andringar: Partial<Kostnad> = {}): Kostnad => ({
  typ: 'kostnad',
  id,
  leverantor: 'Leverantören',
  datum: '2026-03-01',
  period: { from: '2026-01-01', tom: '2026-12-31' },
  betaldAv: 'kassan',
  uppskattad: false,
  total: delar.reduce((summa, d) => summa + d.belopp, 0),
  underlag: [],
  delar,
  ...andringar,
});

export const inbetalning = (
  id: string,
  medlem: string,
  belopp: number,
  andringar: Partial<Inbetalning> = {},
): Inbetalning => ({
  typ: 'inbetalning',
  id,
  datum: '2026-01-15',
  medlem,
  belopp,
  slag: 'medlemsavgift',
  ...andringar,
});

export const intakt = (id: string, belopp: number, andringar: Partial<Intakt> = {}): Intakt => ({
  typ: 'intakt',
  id,
  datum: '2026-06-01',
  beskrivning: 'Avverkning',
  belopp,
  moms: 0,
  skattekoppling: 'skog',
  ...andringar,
});

/** The garbage bill in the spec: 600 fee + 400 usage + 300 moms = 1,300 kr. */
export const sopfakturan = kostnad(
  'sopor',
  [
    del(kr(780), { moms: kr(180), kategori: 'sopor' }),
    del(kr(520), { moms: kr(120), kategori: 'sopor', fallerPa: { brukare: ['a', 'b'] } }),
  ],
  { leverantor: 'Sopbolaget' },
);

/** The family table in the spec. */
export const familjetabellen: Data = {
  installningar: installningar({
    plan: ['a', 'b', 'c'].flatMap((familj) =>
      medlemmar(familj, familj === 'c' ? 3 : 4).map(({ id }, i) => ({
        medlem: id,
        manadsbelopp: i === 3 ? kr(1500) : kr(200),
        from: '2026-01',
      })),
    ),
    bruksavgifter: ['a', 'b'].map((familj) => ({ familj, manadsbelopp: kr(250), from: '2026-01' })),
  }),
  poster: [
    kostnad('forsakring', [del(kr(30_000))]),
    kostnad('underhall', [del(kr(18_000), { kategori: 'underhall' })]),
    kostnad('el', [del(kr(6000), { fallerPa: { brukare: ['a', 'b'] } })]),
  ],
};
