// Répétition espacée, variante SM-2 à quatre boutons (proche d'Anki).
import type { Srs } from './db';
import { t } from '../i18n';

export const DAY = 86_400_000;
export type Grade = 0 | 1 | 2 | 3; // à revoir, difficile, bien, facile

export function newSrs(now = Date.now()): Srs {
  return { due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0 };
}

export function schedule(s: Srs, grade: Grade, now = Date.now()): Srs {
  let { interval, ease, reps, lapses } = s;
  if (grade === 0) {
    lapses += 1;
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, ease - 0.2);
    return { due: now + 10 * 60_000, interval, ease, reps, lapses };
  }
  if (reps === 0) interval = grade === 1 ? 1 : grade === 2 ? 1 : 4;
  else if (reps === 1) interval = grade === 1 ? 3 : grade === 2 ? 6 : 8;
  else {
    const mult = grade === 1 ? 1.2 : grade === 2 ? ease : ease * 1.3;
    interval = Math.max(interval + 1, Math.round(interval * mult));
  }
  if (grade === 1) ease = Math.max(1.3, ease - 0.15);
  if (grade === 3) ease += 0.15;
  reps += 1;
  return { due: now + interval * DAY, interval, ease, reps, lapses };
}

/** Libellé court de l'intervalle que produirait chaque note, affiché sous les boutons. */
export function preview(s: Srs, grade: Grade): string {
  const next = schedule(s, grade, 0);
  if (next.interval === 0) return t('10 min');
  if (next.interval < 30) return t('{n} j', { n: next.interval });
  if (next.interval < 365) return t('{n} mois', { n: Math.round(next.interval / 30) });
  return t('{n} an', { n: (next.interval / 365).toFixed(1) });
}

/** Note déduite d'une réponse QCM en révision espacée. */
export function gradeFromQcm(correct: boolean, fast: boolean): Grade {
  if (!correct) return 0;
  return fast ? 3 : 2;
}
