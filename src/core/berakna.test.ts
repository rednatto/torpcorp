import { describe, expect, test } from 'vitest';
import { berakna, type Summa } from './berakna.ts';
import { del, familjetabellen, inbetalning, installningar, intakt, kostnad, kr, sopfakturan } from './fixturer.ts';
import { periodisera } from './periodisera.ts';
import { manadsbelopp } from './plan.ts';
import { planera } from './planera.ts';
import type { Data, Post } from './schema.ts';

const summa = (tal: number[]) => tal.reduce((a, b) => a + b, 0);
const procent = (kvot: number | null) => Math.round(kvot! * 100);

describe('periodisera', () => {
  test('whole months get the same amount, whatever their length', () => {
    expect([...periodisera(kr(1200), { from: '2027-11-01', tom: '2028-10-31' }).values()]).toEqual(Array(12).fill(kr(100)));
  });

  test('a month that is partly covered counts by its share of days', () => {
    expect([...periodisera(kr(300), { from: '2026-04-16', tom: '2026-06-15' })]).toEqual([
      ['2026-04', kr(75)],
      ['2026-05', kr(150)],
      ['2026-06', kr(75)],
    ]);
    expect([...periodisera(kr(150), { from: '2028-02-01', tom: '2028-03-31' }).values()]).toEqual([kr(75), kr(75)]);
  });

  test('a period within one month stays there', () => {
    expect([...periodisera(101, { from: '2026-02-03', tom: '2026-02-04' })]).toEqual([['2026-02', 101]]);
  });

  test('leftover öre go to the first months, and none are lost', () => {
    expect([...periodisera(100, { from: '2026-01-01', tom: '2026-03-31' }).values()]).toEqual([34, 33, 33]);
    for (const belopp of [1, 99, 100_001, -12_345]) {
      expect(summa([...periodisera(belopp, { from: '2025-11-13', tom: '2027-02-03' }).values()])).toBe(belopp);
    }
  });
});

describe('the garbage bill', () => {
  const r = berakna({ installningar: installningar(), poster: [sopfakturan] }, 2026, '2026-12');

  test('780 falls on everyone and 520 on the two families', () => {
    expect(r.lopande.alla.belopp).toBe(kr(780));
    expect(r.lopande.brukare.belopp).toBe(kr(520));
    expect(r.familjer.map((f) => f.bruk.belopp)).toEqual([kr(260), kr(260), 0]);
    expect(r.familjer.map((f) => f.andelAlla)).toEqual([kr(260), kr(260), kr(260)]);
  });

  test('moms is flagged on both parts', () => {
    expect(r.varningar.filter((v) => v.post === 'sopor')).toHaveLength(2);
  });
});

describe('the family table', () => {
  const r = berakna(familjetabellen, 2026, '2026-12');

  test.each([
    ['a', 16_000, 3000, 19_000, 28_200, 148],
    ['b', 16_000, 3000, 19_000, 28_200, 148],
    ['c', 16_000, 0, 16_000, 7200, 45],
  ])('family %s', (id, alla, bruk, kostnadsandel, plan, kvot) => {
    const f = r.familjer.find((f) => f.familj === id)!;
    expect(f.andelAlla).toBe(kr(alla));
    expect(f.bruk.belopp).toBe(kr(bruk));
    expect(f.kostnadsandel).toBe(kr(kostnadsandel));
    expect(f.plan.total).toBe(kr(plan));
    expect(procent(f.kvot)).toBe(kvot);
  });

  test('totals and coverage', () => {
    expect(r.familjerTotalt.andelAlla).toBe(kr(48_000));
    expect(r.familjerTotalt.bruk).toBe(kr(6000));
    expect(r.familjerTotalt.kostnadsandel).toBe(kr(54_000));
    expect(r.familjerTotalt.plan).toBe(kr(63_600));
    expect(procent(r.familjerTotalt.kvot)).toBe(118);
    expect(r.tackning).toMatchObject({ avgifter: kr(57_600), kostnader: kr(48_000), marginal: kr(9600) });
    expect(procent(r.tackning.kvot)).toBe(120);
    expect(r.bruk).toMatchObject({ avgifter: kr(6000), kostnader: kr(6000), marginal: 0 });
  });

  test('the planning view gives the same figures for the same amounts', () => {
    const { plan, bruksavgifter } = familjetabellen.installningar;
    const p = planera(
      familjetabellen,
      2026,
      {
        medlemmar: Object.fromEntries(plan.map((r) => [r.medlem, r.manadsbelopp])),
        bruksavgifter: Object.fromEntries(bruksavgifter.map((r) => [r.familj, r.manadsbelopp])),
      },
      '2026-12',
    );
    expect(p.tackning).toEqual(r.tackning);
    expect(p.familjer.map((f) => procent(f.kvot))).toEqual([148, 148, 45]);
    expect(p.buffertPerAr).toBe(kr(9600));
    expect(p.brukManadForegaendeAr).toEqual({ a: 0, b: 0, c: 0 });
  });
});

describe('contribution plan', () => {
  const plan = [
    { medlem: 'a1', manadsbelopp: kr(300), from: '2026-07' },
    { medlem: 'a1', manadsbelopp: kr(200), from: '2026-02' },
  ];

  test('the latest row at or before the month applies', () => {
    const rader = plan.map(({ manadsbelopp, from }) => ({ manadsbelopp, from }));
    expect(['2026-01', '2026-02', '2026-06', '2026-07', '2030-01'].map((m) => manadsbelopp(rader, m))).toEqual(
      [0, 200, 200, 300, 300].map(kr),
    );
  });

  test('a change mid-year affects the year and what is left to pay', () => {
    const data: Data = { installningar: installningar({ plan }), poster: [inbetalning('i', 'a1', kr(1000))] };
    const rad = berakna(data, 2026, '2026-08').inbetalningar.medlemmar[0]!;
    // The payment is dated before the first month in the plan.
    expect(rad).toMatchObject({ forvantatHittills: kr(1600), forvantatHelar: kr(2800), kvar: kr(1600) });
    const efter = berakna(
      { ...data, poster: [inbetalning('i', 'a1', kr(1000), { datum: '2026-02-01' })] },
      2026,
      '2026-08',
    );
    expect(efter.inbetalningar.medlemmar[0]!.kvar).toBe(kr(600));
  });
});

describe('left to pay', () => {
  const grund = installningar({
    plan: [{ medlem: 'a1', manadsbelopp: kr(200), from: '2026-01' }],
    bruksavgifter: [{ familj: 'a', manadsbelopp: kr(100), from: '2026-01' }],
  });
  const utlagg = kostnad('bensin', [del(kr(3000), { kategori: 'drivmedel' })], { betaldAv: { medlem: 'a1' } });

  test('outlays larger than expected carry forward as a credit', () => {
    const data = { installningar: grund, poster: [utlagg] };
    const rad = (ar: number, manad: string) => berakna(data, ar, manad).inbetalningar.medlemmar[0]!;
    expect(rad(2026, '2026-12')).toMatchObject({ ingaende: 0, utlagg: { belopp: kr(3000) }, kvar: kr(-600) });
    expect(rad(2027, '2027-02')).toMatchObject({ ingaende: kr(-600), forvantatHittills: kr(400), kvar: kr(-200) });
    expect(rad(2027, '2027-05')).toMatchObject({ ingaende: kr(-600), kvar: kr(400) });
  });

  test('each kind of payment counts where it belongs', () => {
    const r = berakna(
      {
        installningar: grund,
        poster: [
          inbetalning('avgift', 'a1', kr(500)),
          inbetalning('bruk', 'a2', kr(300), { slag: 'bruksavgift' }),
          inbetalning('insats', 'a1', kr(9000), { slag: 'insats' }),
        ],
      },
      2026,
      '2026-12',
    );
    expect(r.inbetalningar.medlemmar[0]!.kvar).toBe(kr(1900));
    expect(r.inbetalningar.familjer[0]!.kvar).toBe(kr(900));
    expect(r.familjer[0]!.betalt.belopp).toBe(kr(800));
    expect(r.kassa!.utgaende).toBe(kr(9800));
  });
});

describe('invariants', () => {
  const poster: Post[] = [
    sopfakturan,
    kostnad('nyar', [del(100_001), del(777, { fallerPa: { brukare: ['c', 'a', 'b'] } })], {
      datum: '2026-11-30',
      period: { from: '2026-11-17', tom: '2027-05-03' },
    }),
    kostnad('tak', [del(kr(20_000), { lopande: false, kategori: 'underhall' })]),
    kostnad('bensin', [del(kr(455.5), { kategori: 'drivmedel', skattekoppling: 'oklart' })], {
      betaldAv: { medlem: 'c1' },
      datum: '2026-07-14',
      period: { from: '2026-07-14', tom: '2026-07-14' },
    }),
    inbetalning('i1', 'a1', kr(2400)),
    inbetalning('i2', 'b1', kr(3000), { slag: 'bruksavgift', datum: '2027-02-01' }),
    inbetalning('i3', 'c1', kr(10_000), { slag: 'insats' }),
    intakt('skog', kr(50_000), { moms: kr(10_000) }),
  ];
  const data: Data = {
    installningar: installningar({
      familjer: [
        { id: 'a', namn: 'A', andel: 3 },
        { id: 'b', namn: 'B', andel: 2 },
        { id: 'c', namn: 'C', andel: 2 },
      ],
      ingaendeSaldo: { datum: '2026-01-01', belopp: kr(1234.56) },
    }),
    poster,
  };

  test('closing = opening + cash in − cash out, and own outlays do not move cash', () => {
    const { kassa } = berakna(data, 2026, '2026-12');
    expect(kassa!.ingaende).toBe(kr(1234.56));
    expect(kassa!.utgaende).toBe(kr(1234.56 + 2400 + 10_000 + 50_000 - 1300 - 1000.01 - 7.77 - 20_000));
    expect(kassa!.kostnader.rader.map((r) => r.post)).not.toContain('bensin');
    const nasta = berakna(data, 2027, '2027-12').kassa!;
    expect(nasta.ingaende).toBe(kassa!.utgaende);
    expect(nasta.utgaende).toBe(kassa!.utgaende + kr(3000));
  });

  test("the families' cost shares add up to the standing costs", () => {
    for (const ar of [2026, 2027]) {
      const r = berakna(data, ar, `${ar}-12`);
      expect(summa(r.familjer.map((f) => f.kostnadsandel))).toBe(r.lopande.total.belopp);
      expect(summa(r.familjer.map((f) => f.engang))).toBe(r.engang.belopp);
      expect(summa(r.lopande.manader.map((m) => m.total))).toBe(r.lopande.total.belopp);
    }
  });

  test('a cost across New Year is fully accounted for over the two years', () => {
    const bara = { ...data, poster: poster.filter((p) => p.id === 'nyar') };
    const ar = [2026, 2027].map((ar) => berakna(bara, ar, `${ar}-12`).lopande.total.belopp);
    expect(summa(ar)).toBe(100_778);
    expect(ar.every((belopp) => belopp > 0)).toBe(true);
  });

  test('estimates never change the balance, the tax page or what is left to pay', () => {
    const uppskattad = (betaldAv: 'kassan' | { medlem: string }, id: string) =>
      kostnad(id, [del(kr(12_000), { kategori: 'fastighetsavgift' })], { uppskattad: true, betaldAv });
    const med = { ...data, poster: [...poster, uppskattad('kassan', 'u1'), uppskattad({ medlem: 'a1' }, 'u2')] };
    const [utan, r] = [data, med].map((d) => berakna(d, 2026, '2026-12')) as [ReturnType<typeof berakna>, ReturnType<typeof berakna>];
    expect(r.kassa).toEqual(utan.kassa);
    expect(r.skatt).toEqual(utan.skatt);
    expect(r.inbetalningar).toEqual(utan.inbetalningar);
    expect(r.lopande.total.belopp).toBe(utan.lopande.total.belopp + kr(24_000));
    expect(r.lopande.uppskattat.belopp).toBe(kr(24_000));
  });

  test('recomputing gives identical results, whatever the file order', () => {
    const a = JSON.stringify(berakna(data, 2026, '2026-12'));
    expect(JSON.stringify(berakna(structuredClone(data), 2026, '2026-12'))).toBe(a);
    expect(JSON.stringify(berakna({ ...data, poster: poster.toReversed() }, 2026, '2026-12'))).toBe(a);
  });

  test('every total equals the sum of the posts it lists', () => {
    const r = berakna(data, 2026, '2026-12');
    let antal = 0;
    const besok = (v: unknown): void => {
      if (v === null || typeof v !== 'object') return;
      if ('rader' in v && 'belopp' in v) {
        const s = v as Summa;
        expect(summa(s.rader.map((rad) => rad.belopp))).toBe(s.belopp);
        antal++;
      }
      Object.values(v).forEach(besok);
    };
    besok(r);
    expect(antal).toBeGreaterThan(20);
  });
});

describe('kassa', () => {
  test('there is no balance before the opening balance, and earlier posts are pointed out', () => {
    const data: Data = {
      installningar: installningar({ ingaendeSaldo: { datum: '2026-07-01', belopp: kr(100) } }),
      poster: [
        kostnad('fore', [del(kr(10))], { datum: '2026-06-30' }),
        kostnad('samma', [del(kr(10))], { datum: '2026-07-01' }),
      ],
    };
    expect(berakna(data, 2025, '2026-12').kassa).toBeNull();
    const r = berakna(data, 2026, '2026-12');
    expect(r.kassa!.utgaende).toBe(kr(90));
    expect(r.varningar.map((v) => v.post)).toContain('fore');
  });
});

describe('tax page', () => {
  test('uses the date paid, groups by tax link with oklart first, and splits out moms', () => {
    const data: Data = {
      installningar: installningar(),
      poster: [
        sopfakturan,
        kostnad('tidigare', [del(kr(500))], { datum: '2025-12-30' }),
        kostnad('avgift', [del(kr(2000), { kategori: 'fastighetsavgift', skattekoppling: 'oklart' })]),
        kostnad('skog', [del(kr(1250), { moms: kr(250), skattekoppling: 'skog', lopande: false })]),
        intakt('virke', kr(125_000), { moms: kr(25_000) }),
      ],
    };
    const { skatt, varningar } = berakna(data, 2026, '2026-12');
    expect(skatt.kostnader.map((k) => [k.skattekoppling, k.kategori, k.foreMoms, k.moms, k.total.belopp])).toEqual([
      ['oklart', 'fastighetsavgift', kr(2000), 0, kr(2000)],
      ['medlemsverksamhet', 'sopor', kr(1000), kr(300), kr(1300)],
      ['skog', 'forsakring', kr(1000), kr(250), kr(1250)],
    ]);
    expect(skatt.fastighetsavgift.belopp).toBe(kr(2000));
    expect(skatt.intakter).toMatchObject([{ skattekoppling: 'skog', foreMoms: kr(100_000), moms: kr(25_000) }]);
    expect(varningar.some((v) => v.text.includes('120\u00a0000'))).toBe(true);
  });
});
