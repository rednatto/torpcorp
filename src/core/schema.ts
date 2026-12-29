import { z } from 'zod';

// Zod otherwise tries `new Function`, which the pages' Content-Security-Policy blocks.
z.config({ jitless: true });

/** Amounts are integer öre. */
export const Ore = z.int();
export type Ore = z.infer<typeof Ore>;

export const Datum = z.iso.date();
export type Datum = z.infer<typeof Datum>;

export const Manad = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Månad skrivs ÅÅÅÅ-MM');
export type Manad = z.infer<typeof Manad>;

/** Ids of posts become file names. */
const Id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Ogiltigt id');
const Namn = z.string().trim().min(1, 'Namn saknas');

const unika = <T>(rader: T[], nyckel: (rad: T) => string) => new Set(rader.map(nyckel)).size === rader.length;

export const Installningar = z.strictObject({
  familjer: z
    .array(z.strictObject({ id: Id, namn: Namn, andel: z.int().min(0).default(1) }))
    .refine((r) => unika(r, (f) => f.id), 'Två familjer har samma id')
    .refine((familjer) => familjer.some((f) => f.andel > 0), 'Minst en familj måste ha en andel'),
  medlemmar: z
    .array(z.strictObject({ id: Id, namn: Namn, familj: Id }))
    .refine((r) => unika(r, (m) => m.id), 'Två medlemmar har samma id'),
  plan: z
    .array(z.strictObject({ medlem: Id, manadsbelopp: Ore.min(0), from: Manad }))
    .refine((r) => unika(r, (p) => `${p.medlem} ${p.from}`), 'En medlem har två belopp från samma månad'),
  bruksavgifter: z
    .array(z.strictObject({ familj: Id, manadsbelopp: Ore.min(0), from: Manad }))
    .refine((r) => unika(r, (b) => `${b.familj} ${b.from}`), 'En familj har två bruksavgifter från samma månad'),
  kategorier: z
    .array(z.strictObject({ id: Id, namn: Namn }))
    .refine((r) => unika(r, (k) => k.id), 'Två kategorier har samma id')
    .refine((k) => k.some(({ id }) => id === 'fastighetsavgift'), 'Kategorin fastighetsavgift måste finnas'),
  ingaendeSaldo: z.strictObject({ datum: Datum, belopp: Ore }),
});
export type Installningar = z.infer<typeof Installningar>;

export const Skattekoppling = z.enum(['medlemsverksamhet', 'skog', 'oklart']);
export type Skattekoppling = z.infer<typeof Skattekoppling>;

export const Period = z
  .strictObject({ from: Datum, tom: Datum })
  .refine((p) => p.from <= p.tom, 'Perioden slutar innan den börjar');
export type Period = z.infer<typeof Period>;

export const Kostnadsdel = z.strictObject({
  belopp: Ore,
  moms: Ore,
  kategori: Id,
  fallerPa: z.union([
    z.literal('alla'),
    z.strictObject({
      brukare: z.array(Id).min(1, 'Välj minst en familj').refine((r) => unika(r, (f) => f), 'Samma familj två gånger'),
    }),
  ]),
  lopande: z.boolean(),
  skattekoppling: Skattekoppling,
});
export type Kostnadsdel = z.infer<typeof Kostnadsdel>;

export const Underlag = z.strictObject({
  fil: z.string().regex(/^[^./\\][^/\\]*$/, 'Ogiltigt filnamn'),
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'Ogiltig kontrollsumma'),
});
export type Underlag = z.infer<typeof Underlag>;

export const Kostnad = z
  .strictObject({
    typ: z.literal('kostnad'),
    id: Id,
    /** May be empty when `notering` says what the cost is for. */
    leverantor: z.string().trim(),
    notering: z.string().optional(),
    datum: Datum,
    period: Period,
    betaldAv: z.union([z.literal('kassan'), z.strictObject({ medlem: Id })]),
    uppskattad: z.boolean(),
    total: Ore,
    underlag: z.array(Underlag),
    delar: z.array(Kostnadsdel).min(1, 'Kostnaden saknar delar'),
  })
  .refine((k) => k.delar.reduce((summa, d) => summa + d.belopp, 0) === k.total, {
    message: 'Delarna är inte lika med totalen',
    path: ['delar'],
  })
  .refine((k) => k.leverantor || k.notering?.trim(), 'Skriv leverantör eller vad det gäller');
export type Kostnad = z.infer<typeof Kostnad>;

export const Inbetalning = z.strictObject({
  typ: z.literal('inbetalning'),
  id: Id,
  datum: Datum,
  medlem: Id,
  belopp: Ore,
  slag: z.enum(['medlemsavgift', 'bruksavgift', 'insats']),
});
export type Inbetalning = z.infer<typeof Inbetalning>;

export const Intakt = z.strictObject({
  typ: z.literal('intakt'),
  id: Id,
  datum: Datum,
  beskrivning: Namn,
  /** Who paid it, such as a forest company. */
  betaldAv: z.string().trim().min(1).optional(),
  belopp: Ore,
  moms: Ore,
  skattekoppling: Skattekoppling,
});
export type Intakt = z.infer<typeof Intakt>;

export const Post = z.discriminatedUnion('typ', [Kostnad, Inbetalning, Intakt]);
export type Post = z.infer<typeof Post>;

export type Data = { installningar: Installningar; poster: Post[] };
