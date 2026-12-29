export class Html {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}

type Varde = Html | string | number | false | null | undefined | readonly Varde[];

const TECKEN: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function rendera(varde: Varde): string {
  if (varde === false || varde === null || varde === undefined) return '';
  if (varde instanceof Html) return varde.text;
  if (typeof varde === 'object') return varde.map(rendera).join('');
  return String(varde).replace(/[&<>"']/g, (t) => TECKEN[t]!);
}

/** Template tag that escapes every value that is not itself `Html`. */
export const html = (delar: TemplateStringsArray, ...varden: Varde[]): Html =>
  new Html(delar.reduce((ut, del, i) => ut + rendera(varden[i - 1]) + del));
