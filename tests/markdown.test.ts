import { describe, expect, it } from 'vitest';
import { parseMarkdown, toPlain } from '../src/ui/markdown';

describe('markdown des résumés', () => {
  it('reconnaît titres, paragraphes et listes imbriquées', () => {
    const b = parseMarkdown('# Titre\n\nUn **paragraphe**\nsur deux lignes.\n\n## Partie\n- point A\n  - détail\n- point B\n1. un\n2. deux');
    expect(b.map((x) => x.type)).toEqual(['h', 'p', 'h', 'list', 'list']);
    expect(b[1]).toEqual({ type: 'p', text: 'Un **paragraphe** sur deux lignes.' });
    expect(b[3]).toEqual({ type: 'list', ordered: false, items: [{ text: 'point A', sub: ['détail'] }, { text: 'point B', sub: [] }] });
    expect(b[4]?.type === 'list' && b[4].ordered).toBe(true);
  });
  it('produit un texte brut sans balisage', () => {
    expect(toPlain('## Titre\n**gras** et *ital*')).toBe('Titre\ngras et ital');
  });
});
