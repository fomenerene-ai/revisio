// Traduction de l'interface. Le texte français sert de clé ; l'anglais est dans i18n-en.ts.
// Variables : t('{n} cartes', { n: 3 }). Le test tests/i18n.test.ts vérifie que chaque clé est traduite.
import { useSyncExternalStore } from 'react';
import { EN } from './i18n-en';
import type { Lang } from './lib/db';

let lang: Lang = 'fr';
const subs = new Set<() => void>();

export function getLang(): Lang {
  return lang;
}

export function setLang(l: Lang): void {
  lang = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  subs.forEach((f) => f());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => lang,
  );
}

export function t(fr: string, vars?: Record<string, string | number>): string {
  let s = lang === 'en' ? (EN[fr] ?? fr) : fr;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** Locale des dates et nombres. */
export function locale(): string {
  return lang === 'en' ? 'en-GB' : 'fr-FR';
}

export const LANG_LABEL: Record<Lang, string> = { fr: 'Français', en: 'English' };

/** Marque une clé à traduire plus tard (constantes) : le texte est passé à t() au rendu. */
export const tk = (fr: string): string => fr;
