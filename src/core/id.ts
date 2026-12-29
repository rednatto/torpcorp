/** Lowercase ASCII words joined by hyphens, safe as file names everywhere. */
export const slug = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-|-$/g, '') || 'post';

/** Adds a number when the id is taken. Case is ignored, as on macOS and Windows disks. */
export function ledigtId(onskat: string, upptagna: Iterable<string>): string {
  const finns = new Set([...upptagna].map((id) => id.toLowerCase()));
  let id = onskat;
  for (let n = 2; finns.has(id.toLowerCase()); n++) id = `${onskat}-${n}`;
  return id;
}
