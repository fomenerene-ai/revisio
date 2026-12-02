import { describe, expect, it } from 'vitest';
import { newSrs, schedule, preview, DAY } from '../src/lib/srs';
import { markSegments, toPageRects } from '../src/features/reader/highlight';
import { parseDelimited } from '../src/lib/transfer';
import { findAll, norm, parseTags } from '../src/lib/text';
import { paginate, splitParagraphs } from '../src/lib/importer';
import type { Highlight } from '../src/lib/db';

describe('srs', () => {
  it('fait progresser les intervalles', () => {
    let s = newSrs(0);
    s = schedule(s, 2, 0);
    expect(s.interval).toBe(1);
    s = schedule(s, 2, 0);
    expect(s.interval).toBe(6);
    s = schedule(s, 2, 0);
    expect(s.interval).toBe(15);
    expect(s.due).toBe(15 * DAY);
  });
  it('remet à zéro sur un oubli et baisse la facilité', () => {
    const s = schedule(schedule(newSrs(0), 3, 0), 0, 0);
    expect(s.reps).toBe(0);
    expect(s.lapses).toBe(1);
    expect(s.due).toBe(10 * 60_000);
    expect(s.ease).toBeCloseTo(2.45);
  });
  it('affiche un aperçu lisible', () => {
    expect(preview(newSrs(0), 0)).toBe('10 min');
    expect(preview(newSrs(0), 3)).toBe('4 j');
  });
});

describe('surlignage', () => {
  it('convertit et fusionne les rectangles d’une même ligne', () => {
    const page = { left: 100, top: 100, width: 500, height: 1000 };
    const r = toPageRects(
      [
        { left: 150, top: 200, width: 100, height: 20 },
        { left: 250, top: 200, width: 100, height: 20 },
        { left: 150, top: 230, width: 50, height: 20 },
      ],
      page,
    );
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({ x: 0.1, y: 0.1, w: 0.4, h: 0.02 });
  });
  it('découpe un paragraphe sans chevauchement', () => {
    const h = (id: string, text: string) => ({ id, text }) as Highlight;
    const segs = markSegments('le chat et le chien', [h('a', 'chat'), h('b', 'le')]);
    expect(segs.map((s) => [s.text, s.hl?.id])).toEqual([
      ['le', 'b'],
      [' ', undefined],
      ['chat', 'a'],
      [' et le chien', undefined],
    ]);
  });
});

describe('texte', () => {
  it('ignore accents et casse', () => {
    expect(norm('Élève')).toBe('eleve');
    expect(findAll('Une Élève studieuse', 'eleve')[0]?.match).toBe('Élève');
  });
  it('analyse les étiquettes', () => {
    expect(parseTags('Anatomie, s1 ;#partiel, s1')).toEqual(['anatomie', 's1', 'partiel']);
  });
  it('découpe en paragraphes puis en pages logiques', () => {
    const paras = splitParagraphs('a\n\nb\r\n\r\nc');
    expect(paras).toEqual(['a', 'b', 'c']);
    expect(paginate(Array.from({ length: 25 }, (_, i) => `p${i}`))).toHaveLength(3);
  });
});

describe('import CSV', () => {
  it('détecte le séparateur et gère les guillemets', () => {
    expect(parseDelimited('"a;b";c\nd;"e ""f"""')).toEqual([
      ['a;b', 'c'],
      ['d', 'e "f"'],
    ]);
    expect(parseDelimited('#separator:tab\nrecto\tverso<br>suite')).toEqual([['recto', 'verso\nsuite']]);
  });
});
