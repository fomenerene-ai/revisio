// Calculs de surlignage indépendants du rendu (testables).
import type { Highlight, Rect } from '../../lib/db';

/** Rectangles d'une sélection, convertis en fractions de la page et fusionnés par ligne. */
export function toPageRects(rects: DOMRect[] | { left: number; top: number; width: number; height: number }[], page: { left: number; top: number; width: number; height: number }): Rect[] {
  const out: Rect[] = [];
  const sorted = [...rects]
    .filter((r) => r.width > 1 && r.height > 1)
    .sort((a, b) => a.top - b.top || a.left - b.left);
  for (const r of sorted) {
    const x = (r.left - page.left) / page.width;
    const y = (r.top - page.top) / page.height;
    const w = r.width / page.width;
    const h = r.height / page.height;
    const last = out[out.length - 1];
    // même ligne et contigu : on fusionne
    if (last && Math.abs(last.y - y) < h * 0.5 && x <= last.x + last.w + 0.01 && x + w >= last.x - 0.01) {
      const nx = Math.min(last.x, x);
      last.w = Math.max(last.x + last.w, x + w) - nx;
      last.x = nx;
      last.h = Math.max(last.h, h);
    } else {
      out.push({ x, y, w, h });
    }
  }
  return out.filter((r) => r.x >= -0.01 && r.y >= -0.01 && r.x < 1 && r.y < 1);
}

export interface Segment {
  text: string;
  hl?: Highlight;
}

/** Découpe un paragraphe en segments surlignés ou non (première occurrence de chaque passage). */
export function markSegments(text: string, hls: Highlight[]): Segment[] {
  const spans: { start: number; end: number; hl: Highlight }[] = [];
  for (const h of hls) {
    if (!h.text) continue;
    let from = 0;
    let i = text.indexOf(h.text, from);
    // évite les chevauchements : prend la prochaine occurrence libre
    while (i !== -1 && spans.some((s) => i < s.end && i + h.text.length > s.start)) {
      from = i + 1;
      i = text.indexOf(h.text, from);
    }
    if (i !== -1) spans.push({ start: i, end: i + h.text.length, hl: h });
  }
  spans.sort((a, b) => a.start - b.start);
  const out: Segment[] = [];
  let pos = 0;
  for (const s of spans) {
    if (s.start > pos) out.push({ text: text.slice(pos, s.start) });
    out.push({ text: text.slice(s.start, s.end), hl: s.hl });
    pos = s.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}
