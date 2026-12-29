import { describe, expect, test } from 'vitest';
import { berakna } from '../core/berakna.ts';
import { del, familjetabellen, inbetalning, intakt, kostnad, kr, sopfakturan } from '../core/fixturer.ts';
import type { Data } from '../core/schema.ts';
import { rapport } from './rapport.ts';

const data: Data = {
  ...familjetabellen,
  poster: [
    ...familjetabellen.poster,
    {
      ...sopfakturan,
      leverantor: '<script>alert(1)</script>',
      underlag: [{ fil: 'sopor #1.pdf', sha256: 'a'.repeat(64) }],
    },
    kostnad('uppskattning', [del(kr(1200))], { uppskattad: true }),
    kostnad('bensin', [del(kr(500), { kategori: 'drivmedel', skattekoppling: 'oklart' })], { betaldAv: { medlem: 'c1' } }),
    kostnad('tak', [del(kr(9000), { lopande: false })]),
    inbetalning('avgift', 'a1', kr(2400)),
    inbetalning('bruk', 'b1', kr(250), { slag: 'bruksavgift' }),
    intakt('virke', kr(12_500), { moms: kr(2500) }),
  ],
};
const resultat = berakna(data, 2026, '2026-12');
const sida = rapport(data, resultat, { underlagslankar: true });

const alla = (monster: RegExp) => [...sida.matchAll(monster)].map((m) => m[1]!);

describe('rapport', () => {
  test('has the six pages', () => {
    expect(alla(/<section class="sida" id="([^"]+)"/g)).toEqual([
      'oversikt', 'familjer', 'inbetalningar', 'kostnader', 'kassan', 'skatt',
    ]);
  });

  test('every internal link has a target, and ids are unique', () => {
    const id = alla(/ id="([^"]+)"/g);
    expect(new Set(id).size).toBe(id.length);
    for (const mal of alla(/href="#([^"]+)"/g)) expect(id).toContain(mal);
  });

  test('loads nothing: no scripts, and no resources with an address', () => {
    expect(sida).not.toMatch(/<script|<link|<img|<iframe|\ssrc=|url\(|@import/i);
    expect(sida).toContain("default-src 'none'");
  });

  test('text from the data is escaped', () => {
    expect(sida).toContain('&lt;script&gt;alert(1)');
  });

  test('every amount in a total row or tile is a link', () => {
    const sidor = sida.slice(0, sida.indexOf('class="sida detalj"'));
    const totaler = [...sidor.matchAll(/<(tfoot|strong)>([\s\S]*?)<\/\1>/g)].map((m) => m[2]!);
    expect(totaler.length).toBeGreaterThan(8);
    for (const rad of totaler) {
      expect(rad.replace(/<a [\s\S]*?<\/a>/g, '')).not.toMatch(/[1-9][\d\u00a0]*\u00a0kr/);
    }
  });

  test('shows both a healthy pot and an uneven balance between families', () => {
    const utanVarningar = rapport(familjetabellen, berakna(familjetabellen, 2026, '2026-12'), { underlagslankar: false });
    const oversikt = utanVarningar.slice(utanVarningar.indexOf('id="oversikt"'), utanVarningar.indexOf('id="familjer"'));
    for (const text of ['120\u00a0%', '148\u00a0%', '45\u00a0%']) expect(oversikt).toContain(text);
  });

  test('the front page keeps to the main figures, with notes last', () => {
    const oversikt = sida.slice(sida.indexOf('id="oversikt"'), sida.indexOf('id="familjer"'));
    expect(oversikt).not.toContain('Kvar att betala');
    expect(oversikt.indexOf('class="varning"')).toBeGreaterThan(oversikt.lastIndexOf('</table>'));
  });

  test('text sizes follow the browser setting everywhere', () => {
    expect(sida).not.toMatch(/font(-size)?:[^;}]*\dpx/);
  });

  test('links to bills only when asked to', () => {
    expect(sida).toContain('href="../underlag/sopor%20%231.pdf"');
    expect(rapport(data, resultat, { underlagslankar: false })).not.toContain('../underlag/');
  });

  test('is the same every time', () => {
    const igen = structuredClone(data);
    expect(rapport(igen, berakna(igen, 2026, '2026-12'), { underlagslankar: true })).toBe(sida);
  });
});
