// Mode examen QCM : questions et propositions mélangées, chrono, note finale, correction détaillée.
import { useEffect, useMemo, useState } from 'react';
import { db, type Card, type Deck } from '../../lib/db';
import { shuffle } from '../../lib/text';
import { Confetti, Icon, go } from '../../ui/kit';
import { t } from '../../i18n';

const L = (i: number) => String.fromCharCode(65 + i);

interface Q {
  card: Card;
  order: number[]; // ordre d'affichage -> index d'origine
}

function fmt(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ExamView({ deckId }: { deckId: string }) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [all, setAll] = useState<Card[]>([]);
  const [setup, setSetup] = useState({ count: 20, minutes: 0 });
  const [qs, setQs] = useState<Q[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [start, setStart] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState<{ score: number; ms: number } | null>(null);

  useEffect(() => {
    void (async () => {
      setDeck((await db.decks.get(deckId)) ?? null);
      const cards = (await db.cards.where('deckId').equals(deckId).toArray()).filter((c) => c.options.length);
      setAll(cards);
      setSetup((s) => ({ ...s, count: Math.min(20, cards.length) }));
    })();
  }, [deckId]);

  useEffect(() => {
    if (!qs || done) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [qs, done]);

  const limit = setup.minutes * 60_000;
  const elapsed = now - start;

  const begin = () => {
    setQs(shuffle(all).slice(0, setup.count).map((card) => ({ card, order: shuffle(card.options.map((_, i) => i)) })));
    setAnswers({});
    setDone(null);
    setStart(Date.now());
    setNow(Date.now());
  };

  const finish = async () => {
    if (!qs || done) return;
    const ms = Date.now() - start;
    let score = 0;
    for (const q of qs) {
      const a = answers[q.card.id] ?? [];
      if (a.length === q.card.correct.length && a.every((x) => q.card.correct.includes(x))) score++;
    }
    await db.exams.add({ deckId, ts: Date.now(), score, total: qs.length, durationMs: ms });
    setDone({ score, ms });
    window.scrollTo({ top: 0 });
    document.querySelector('main')?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (limit && qs && !done && elapsed >= limit) void finish();
  });

  const answered = useMemo(() => Object.values(answers).filter((a) => a.length).length, [answers]);

  if (!deck) return null;

  if (!qs) {
    return (
      <div className="page study">
        <button className="btn ghost" onClick={() => go(`/deck/${deckId}`)}>
          <Icon name="back" /> {deck.name}
        </button>
        <div className="card stack" style={{ marginTop: 14, padding: 28 }}>
          <div className="kpi">
            <div className="ic c-violet"><Icon name="timer" /></div>
            <div>
              <h1 style={{ margin: 0 }}>{t('Mode examen')}</h1>
              <span>{t('Conditions réelles : tout est mélangé, la correction arrive à la fin.')}</span>
            </div>
          </div>
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <label className="field" style={{ flex: 1, minWidth: 180 }}>
              {t('Questions (sur {n})', { n: all.length })}
              <input className="input" type="number" min={1} max={all.length} value={setup.count} onChange={(e) => setSetup({ ...setup, count: Math.max(1, Math.min(all.length, +e.target.value || 1)) })} />
            </label>
            <label className="field" style={{ flex: 1, minWidth: 180 }}>
              {t('Temps limite')}
              <select className="input" value={setup.minutes} onChange={(e) => setSetup({ ...setup, minutes: +e.target.value })}>
                <option value={0}>{t('Sans limite')}</option>
                {[5, 10, 15, 20, 30, 45, 60, 90, 120].map((m) => (
                  <option key={m} value={m}>{t('{n} minutes', { n: m })}</option>
                ))}
              </select>
            </label>
          </div>
          <button className="btn primary lg" disabled={!all.length} onClick={begin}>
            <Icon name="play" /> {t("Commencer l'examen")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page study">
      {done && done.score / qs.length >= 0.6 && <Confetti />}
      <div className="exam-bar">
        <button className="btn icon ghost" aria-label={t('Quitter')} onClick={() => go(`/deck/${deckId}`)}>
          <Icon name="close" />
        </button>
        <b style={{ flex: 1, fontSize: 17, fontWeight: 900 }}>{deck.name}</b>
        {!done && (
          <>
            <span className="score-pill"><span className="muted">{t('{n}/{total} répondues', { n: answered, total: qs.length })}</span></span>
            <span className={`timer ${limit && limit - elapsed < 60_000 ? 'low' : ''}`}>
              <Icon name="clock" /> {limit ? fmt(Math.max(0, limit - elapsed)) : fmt(elapsed)}
            </span>
          </>
        )}
      </div>
      {!done && (
        <div className="progress" style={{ marginTop: 0 }}>
          <i style={{ width: `${Math.max(3, (answered / qs.length) * 100)}%` }} />
        </div>
      )}

      {done && (
        <div className="card result" style={{ marginBottom: 20 }}>
          <div className="ring lg" style={{ ['--p' as string]: Math.round((done.score / qs.length) * 100), ['--c' as string]: done.score / qs.length >= 0.5 ? 'var(--ok)' : 'var(--bad)' }}>
            <div>
              <b>{((done.score / qs.length) * 20).toFixed(1)}</b>
              <span>{t('sur 20')}</span>
            </div>
          </div>
          <h1>{done.score / qs.length >= 0.8 ? t('Brillant !') : done.score / qs.length >= 0.5 ? t('Examen réussi') : t('À retravailler')}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {t('{n} bonnes réponses sur {total} · {pct} % · en {time}', { n: done.score, total: qs.length, pct: Math.round((done.score / qs.length) * 100), time: fmt(done.ms) })}
          </p>
          <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
            <button className="btn" onClick={() => go(`/deck/${deckId}`)}>{t('Retour au paquet')}</button>
            <button className="btn primary" onClick={begin}><Icon name="refresh" /> {t('Recommencer')}</button>
          </div>
        </div>
      )}

      <div className="stack" style={{ gap: 24 }}>
        {qs.map((q, n) => {
          const a = answers[q.card.id] ?? [];
          const multi = q.card.correct.length > 1;
          const right = a.length === q.card.correct.length && a.every((x) => q.card.correct.includes(x));
          return (
            <section key={q.card.id} className="card stack">
              <div style={{ fontWeight: 800, fontSize: 18 }}>
                <span className="q-num">{n + 1}</span>
                {q.card.front}
                {multi && <span className="muted small"> {t('(plusieurs réponses)')}</span>}
                {done && <span style={{ color: right ? 'var(--ok)' : 'var(--bad)' }}> {right ? '✓' : '✗'}</span>}
              </div>
              {q.order.map((orig, pos) => {
                const sel = a.includes(orig);
                const cls = done ? (q.card.correct.includes(orig) ? 'good' : sel ? 'wrong' : '') : sel ? 'sel' : '';
                return (
                  <button
                    key={orig}
                    className={`opt ${cls}`}
                    disabled={!!done}
                    onClick={() =>
                      setAnswers({ ...answers, [q.card.id]: multi ? (sel ? a.filter((x) => x !== orig) : [...a, orig]) : [orig] })
                    }
                  >
                    <span className="letter">{L(pos)}</span>
                    <span>{q.card.options[orig]}</span>
                  </button>
                );
              })}
              {done && q.card.explanation && (
                <div className={`explain ${right ? 'good' : 'bad'}`}>
                  <span className="ic"><Icon name={right ? 'check' : 'close'} /></span>
                  <div>{q.card.explanation}</div>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {!done && (
        <div className="sticky-foot">
          <button className="btn primary lg block" onClick={finish}>
            {t('Terminer et corriger')}
          </button>
        </div>
      )}
    </div>
  );
}
