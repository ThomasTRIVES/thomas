// PDF minimal d'une page contenant une image JPEG (export des moodboards) — généré localement, sans bibliothèque.
/** Lit largeur / hauteur d'un JPEG (marqueur SOF). */
export function jpegSize(b: Uint8Array): { w: number; h: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1]; const len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + len;
  }
  return null;
}
/** Page A4 paysage (842 × 595 pt) ou portrait selon l'image, image centrée avec marge. */
export function pdfFromJpeg(jpg: Uint8Array, title = 'Moodboard'): Uint8Array {
  const sz = jpegSize(jpg); if (!sz) throw new Error('JPEG invalide');
  const land = sz.w >= sz.h; const PW = land ? 842 : 595, PH = land ? 595 : 842, M = 24;
  const k = Math.min((PW - 2 * M) / sz.w, (PH - 2 * M) / sz.h); const dw = sz.w * k, dh = sz.h * k, dx = (PW - dw) / 2, dy = (PH - dh) / 2;
  const enc = new TextEncoder(); const parts: Uint8Array[] = []; const offs: number[] = []; let n = 0;
  const push = (x: string | Uint8Array) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); n += u.length; };
  const esc = (s: string) => s.replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7e]/g, '?');
  const content = `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${dx.toFixed(2)} ${dy.toFixed(2)} cm /Im0 Do Q`;
  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  const obj = (id: number, body: string | (() => void)) => { offs[id] = n; push(`${id} 0 obj\n`); if (typeof body === 'string') push(body); else body(); push('\nendobj\n'); };
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(4, () => { push(`<< /Type /XObject /Subtype /Image /Width ${sz.w} /Height ${sz.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push('\nendstream'); });
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  obj(6, `<< /Title (${esc(title)}) /Producer (Room Design Studio) >>`);
  const xref = n; push(`xref\n0 7\n0000000000 65535 f \n${offs.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
