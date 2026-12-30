const START = '#namn=';

/** A link to Kvitto with names to choose from. Browsers never send the part after # to the host. */
export const kvittolank = (kvitto: string, namn: string[]): string =>
  `${kvitto}${START}${namn.map(encodeURIComponent).join(',')}`;

/** Null when the link holds no names that can be read. */
export function namnUrLank(hash: string): string[] | null {
  if (!hash.startsWith(START)) return null;
  try {
    const namn = hash.slice(START.length).split(',').map((n) => decodeURIComponent(n).trim()).filter(Boolean);
    return namn.length ? [...new Set(namn)] : null;
  } catch {
    return null;
  }
}
