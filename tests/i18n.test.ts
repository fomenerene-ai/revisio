import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { EN } from '../src/i18n-en';
import { setLang, t } from '../src/i18n';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) && !p.endsWith('i18n-en.ts') ? [p] : [];
  });
}
const unq = (s: string) => s.replace(/\\(['"\\])/g, '$1');

/** Toutes les clés littérales passées à t(), tk() et plural(). */
function keys(): Set<string> {
  const out = new Set<string>();
  for (const p of files('src')) {
    const src = readFileSync(p, 'utf8');
    for (const m of src.matchAll(/\b(?:t|tk)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) out.add(unq(m[2] ?? ''));
    for (const m of src.matchAll(/\bplural\(\s*[^,]+,\s*(['"])((?:\\.|(?!\1).)*)\1\s*,\s*(['"])((?:\\.|(?!\3).)*)\3/g)) {
      out.add(unq(m[2] ?? ''));
      out.add(unq(m[4] ?? ''));
    }
  }
  return out;
}

describe('traduction', () => {
  it('chaque texte de l’interface a sa version anglaise', () => {
    const missing = [...keys()].filter((k) => !(k in EN));
    expect(missing).toEqual([]);
  });
  it('les variables sont conservées dans la traduction', () => {
    for (const [fr, en] of Object.entries(EN)) {
      const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(vars(en), fr).toEqual(vars(fr));
    }
  });
  it('traduit et remplace les variables', () => {
    setLang('en');
    expect(t('Page {n}', { n: 3 })).toBe('Page 3');
    expect(t('texte inconnu')).toBe('texte inconnu');
    setLang('fr');
    expect(t('Page {n}', { n: 3 })).toBe('Page 3');
    expect(t('Réglages')).toBe('Réglages');
  });
});
