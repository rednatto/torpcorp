// Writes an invented data folder: node scripts/exempel.ts <folder>
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { dataTillTexter, sha256, underlagsfil } from '../src/core/mapp.ts';
import type { Data, Kostnad, Kostnadsdel } from '../src/core/schema.ts';
import { enkelPdf } from './enkel-pdf.ts';

const mapp = process.argv[2];
if (!mapp) throw new Error('Ange en mapp: node scripts/exempel.ts <mapp>');

const kr = (kronor: number) => Math.round(kronor * 100);
const underlag = new Map<string, Uint8Array<ArrayBuffer>>();

const del = (belopp: number, kategori: string, ovrigt: Partial<Kostnadsdel> = {}): Kostnadsdel => ({
  belopp: kr(belopp),
  moms: 0,
  kategori,
  fallerPa: 'alla',
  lopande: true,
  skattekoppling: 'medlemsverksamhet',
  ...ovrigt,
});

type Ovrigt = Partial<Kostnad> & { faktura?: string[] };

async function kostnad(
  id: string,
  leverantor: string,
  datum: string,
  [from, tom]: [string, string],
  delar: Kostnadsdel[],
  { faktura, ...ovrigt }: Ovrigt = {},
): Promise<Kostnad> {
  const kopplade: Kostnad['underlag'] = [];
  if (faktura) {
    const data = enkelPdf([leverantor, ...faktura]);
    underlag.set(`${id}.pdf`, data);
    kopplade.push({ fil: `${id}.pdf`, sha256: await sha256(data) });
  }
  return {
    typ: 'kostnad',
    id,
    leverantor,
    datum,
    period: { from, tom },
    betaldAv: 'kassan',
    uppskattad: false,
    total: delar.reduce((s, d) => s + d.belopp, 0),
    underlag: kopplade,
    delar,
    ...ovrigt,
  };
}

const bruk = { fallerPa: { brukare: ['norr', 'soder'] } };
const helaret: [string, string] = ['2026-01-01', '2026-12-31'];

const familjer = [
  { id: 'norr', namn: 'Familjen Norr', medlemmar: ['Asta', 'Birk', 'Cleo', 'Dag'] },
  { id: 'soder', namn: 'Familjen Söder', medlemmar: ['Ebbe', 'Freja', 'Gry', 'Hedda'] },
  { id: 'vaster', namn: 'Familjen Väster', medlemmar: ['Ivar', 'Juni', 'Kaj'] },
];
const medlemmar = familjer.flatMap((f) =>
  f.medlemmar.map((namn, i) => ({ id: namn.toLowerCase(), namn, familj: f.id, manadsbelopp: kr(i === 3 ? 1500 : 200) })),
);

const data: Data = {
  installningar: {
    familjer: familjer.map(({ id, namn }) => ({ id, namn, andel: 1 })),
    medlemmar: medlemmar.map(({ id, namn, familj }) => ({ id, namn, familj })),
    plan: [
      ...medlemmar.map(({ id, manadsbelopp }) => ({ medlem: id, manadsbelopp, from: '2026-01' })),
      { medlem: 'ivar', manadsbelopp: kr(300), from: '2026-07' },
    ],
    bruksavgifter: ['norr', 'soder'].map((familj) => ({ familj, manadsbelopp: kr(250), from: '2026-01' })),
    kategorier: [
      { id: 'sopor', namn: 'Sopor' },
      { id: 'el', namn: 'El' },
      { id: 'forsakring', namn: 'Försäkring' },
      { id: 'drivmedel', namn: 'Drivmedel' },
      { id: 'underhall', namn: 'Underhåll' },
      { id: 'fastighetsavgift', namn: 'Fastighetsavgift' },
    ],
    ingaendeSaldo: { datum: '2026-01-01', belopp: kr(8450) },
  },
  poster: [
    await kostnad('2026-02-10-sopor', 'Sopbolaget', '2026-02-10', helaret, [
      del(780, 'sopor', { moms: kr(180) }),
      del(520, 'sopor', { moms: kr(120), ...bruk }),
    ], { faktura: ['Faktura 2026-0117', 'Fast del 600,00 kr', 'Rörlig del 400,00 kr', 'Moms 300,00 kr', 'Att betala 1 300,00 kr'] }),
    await kostnad('2026-01-20-hus', 'Husförsäkringar', '2026-01-20', ['2025-12-15', '2026-12-14'], [
      del(14_600, 'forsakring'),
    ], { faktura: ['Premie 14 600,00 kr', 'Period 2025-12-15 - 2026-12-14'] }),
    await kostnad('2026-04-02-el', 'Elnätet', '2026-04-02', ['2026-01-01', '2026-03-31'], [
      del(1500, 'el', { moms: kr(300) }),
      del(2250, 'el', { moms: kr(450), ...bruk }),
    ], { faktura: ['Fast del 1 200,00 kr', 'Rörlig del 1 800,00 kr', 'Moms 25% 750,00 kr', 'Att betala 3 750,00 kr'] }),
    await kostnad('uppskattning-el', 'Elnätet', '2026-12-31', ['2026-04-01', '2026-12-31'], [
      del(4500, 'el', { moms: kr(900) }),
      del(3000, 'el', { moms: kr(600), ...bruk }),
    ], { uppskattad: true }),
    await kostnad('2026-06-14-bensin', 'Macken', '2026-06-14', ['2026-06-14', '2026-06-14'], [
      del(612.5, 'drivmedel', { moms: kr(122.5), skattekoppling: 'oklart' }),
    ], { betaldAv: { medlem: 'ivar' }, notering: 'Bensin till röjsågen', faktura: ['Bensin 612,50 kr', 'varav moms 122,50 kr'] }),
    await kostnad('2026-08-20-tak', 'Takläggaren', '2026-08-20', ['2026-08-01', '2026-08-31'], [
      del(22_500, 'underhall', { moms: kr(4500), lopande: false }),
    ], { faktura: ['Arbete 18 000,00 kr', 'Moms 4 500,00 kr', 'Att betala 22 500,00 kr'] }),
    await kostnad('2026-11-02-avgift', 'Skatteverket', '2026-11-02', helaret, [
      del(9525, 'fastighetsavgift', { skattekoppling: 'oklart' }),
    ]),
    // Kaj has only paid for the first half of the year.
    ...medlemmar.flatMap(({ id, manadsbelopp }) =>
      (id === 'kaj' ? ['06'] : ['06', '12']).map((manad) => ({
        typ: 'inbetalning' as const,
        id: `2026-${manad}-${id}`,
        datum: `2026-${manad}-01`,
        medlem: id,
        belopp: manadsbelopp * 6,
        slag: 'medlemsavgift' as const,
      })),
    ),
    ...['asta', 'ebbe'].map((medlem) => ({
      typ: 'inbetalning' as const,
      id: `2026-bruk-${medlem}`,
      datum: '2026-06-01',
      medlem,
      belopp: kr(3000),
      slag: 'bruksavgift' as const,
    })),
    {
      typ: 'intakt',
      id: '2026-09-15-virke',
      datum: '2026-09-15',
      beskrivning: 'Virke efter gallring',
      belopp: kr(125_000),
      moms: kr(25_000),
      skattekoppling: 'skog',
    },
  ],
};

const filer = new Map<string, string | Uint8Array>(dataTillTexter(data));
for (const [fil, bytes] of underlag) filer.set(underlagsfil(fil), bytes);
for (const [namn, innehall] of filer) {
  await mkdir(dirname(join(mapp, namn)), { recursive: true });
  await writeFile(join(mapp, namn), innehall);
}
console.log(`Skrev ${data.poster.length} påhittade poster till ${mapp}`);
