/** A one-page PDF with one line of Latin-1 text per row. Enough for invented bills. */
export function enkelPdf(rader: string[]): Uint8Array<ArrayBuffer> {
  const text = rader
    .map((rad, i) => `BT /F1 14 Tf 60 ${760 - i * 32} Td (${rad.replace(/[\\()]/g, '\\$&')}) Tj ET`)
    .join('\n');
  const objekt = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const start = objekt.map((o, i) => {
    const har = pdf.length;
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return har;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objekt.length + 1}\n0000000000 65535 f \n`;
  pdf += start.map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objekt.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (tecken) => tecken.charCodeAt(0));
}
