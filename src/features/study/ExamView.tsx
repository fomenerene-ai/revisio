// Mode examen QCM : questions et propositions mélangées, chrono, note finale, correction détaillée.
import { useEffect, useMemo, useState } from 'react';
import { db, type Card, type Deck } from '../../lib/db';
import { shuffle } from '../../lib/text';
import { Icon, go } from '../../ui/kit';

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
        <div className="card stack" style={{ marginTop: 12 }}>
          <h1>Mode examen</h1>
          <p className="muted" style={{ margin: 0 }}>Les questions et les propositions sont mélangées. La correction s'affiche à la fin.</p>
          <label className="field">
            Nombre de questions (sur {all.length})
            <input className="input" type="number" min={1} max={all.length} value={setup.count} onChange={(e) => setSetup({ ...setup, count: Math.max(1, Math.min(all.length, +e.target.value || 1)) })} />
          </label>
          <label className="field">
            Temps limite en minutes (0 = sans limite)
            <input className="input" type="number" min={0} max={300} value={setup.minutes} onChange={(e) => setSetup({ ...setup, minutes: Math.max(0, +e.target.value || 0) })} />
          </label>
          <button className="btn primary" disabled={!all.length} onClick={begin}>
            <Icon name="play" /> Commencer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page study">
      <div className="row" style={{ position: 'sticky', top: 0, background: 'var(--bg)', zIndex: 5, padding: '8px 0' }}>
        <button className="btn icon ghost" aria-label="Quitter" onClick={() => go(`/deck/${deckId}`)}>
          <Icon name="close" />
        </button>
        <b style={{ flex: 1 }}>{deck.name}</b>
        {!done && (
          <>
            <span className="muted small">{answered}/{qs.length}</span>
            <span className="tag" style={{ fontSize: 15, color: limit && limit - elapsed < 60_000 ? 'var(--bad)' : undefined }}>
              ⏱ {limit ? fmt(Math.max(0, limit - elapsed)) : fmt(elapsed)}
            </span>
            <button className="btn primary" onClick={finish}>Terminer</button>
          </>
        )}
      </div>

      {done && (
        <div className="card" style={{ textAlign: 'center', marginBottom: 16 }}>
          <div className="muted">Résultat</div>
          <div style={{ fontSize: 44, fontWeight: 700, color: done.score / qs.length >= 0.5 ? 'var(--ok)' : 'var(--bad)' }}>
            {done.score} / {qs.length}
          </div>
          <div className="muted">
            {Math.round((done.score / qs.length) * 100)} % · {fmt(done.ms)} · note sur 20 : {((done.score / qs.length) * 20).toFixed(1)}
          </div>
          <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
            <button className="btn" onClick={() => go(`/deck/${deckId}`)}>Retour au paquet</button>
            <button className="btn primary" onClick={begin}>Recommencer</button>
          </div>
        </div>
      )}

      <div className="stack" style={{ gap: 24 }}>
        {qs.map((q, n) => {
          const a = answers[q.card.id] ?? [];
          const multi = q.card.correct.length > 1;
          const right = a.length === q.card.correct.length && a.every((x) => q.card.correct.includes(x));
          return (
            <section key={q.card.id} className="stack">
              <div style={{ fontWeight: 600, fontSize: 18 }}>
                {n + 1}. {q.card.front}
                {multi && <span className="muted small"> (plusieurs réponses)</span>}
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
              {done && q.card.explanation && <div className="explain">{q.card.explanation}</div>}
            </section>
          );
        })}
      </div>
      {!done && (
        <button className="btn primary" style={{ width: '100%', marginTop: 24 }} onClick={finish}>
          Terminer et corriger
        </button>
      )}
    </div>
  );
}
