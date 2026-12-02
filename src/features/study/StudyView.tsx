// Révision espacée : flashcards (4 boutons) et questions de QCM (note automatique).
import { useEffect, useState } from 'react';
import { db, type Card } from '../../lib/db';
import { preview, schedule, type Grade } from '../../lib/srs';
import { shuffle } from '../../lib/text';
import { Icon, go, plural } from '../../ui/kit';

const L = (i: number) => String.fromCharCode(65 + i);
const SESSION_MAX = 100;

export function StudyView({ deckId, practice }: { deckId: string; practice: boolean }) {
  const [queue, setQueue] = useState<Card[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [stats, setStats] = useState({ ok: 0, ko: 0 });
  const [title, setTitle] = useState('');
  const [startedAt, setStartedAt] = useState(Date.now());

  useEffect(() => {
    (async () => {
      const now = Date.now();
      let cards: Card[];
      if (deckId === 'all') {
        cards = await db.cards.where('due').belowOrEqual(now).toArray();
        setTitle('Toutes les révisions');
      } else {
        const deck = await db.decks.get(deckId);
        setTitle(deck?.name ?? '');
        const all = await db.cards.where('deckId').equals(deckId).toArray();
        cards = practice ? all : all.filter((c) => c.due <= now);
      }
      // nouvelles cartes et retards mélangés, plafonnés par session
      setQueue(shuffle(cards).slice(0, SESSION_MAX));
      setStartedAt(Date.now());
    })();
  }, [deckId, practice]);

  const card = queue?.[idx];
  const isQcm = !!card && card.options.length > 0;

  const next = async (grade: Grade, correct: boolean) => {
    if (!card) return;
    const now = Date.now();
    const srs = schedule(card, grade, now);
    await db.cards.update(card.id, { ...srs });
    await db.reviews.add({ cardId: card.id, deckId: card.deckId, ts: now, grade, correct });
    setStats((s) => (correct ? { ...s, ok: s.ok + 1 } : { ...s, ko: s.ko + 1 }));
    // une carte ratée revient en fin de session
    if (grade === 0 && queue) setQueue([...queue, { ...card, ...srs }]);
    setIdx((i) => i + 1);
    setShown(false);
    setPicked([]);
    setStartedAt(Date.now());
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card || isQcm) return;
      if (!shown && (e.key === ' ' || e.key === 'Enter')) (e.preventDefault(), setShown(true));
      else if (shown && ['1', '2', '3', '4'].includes(e.key)) void next((Number(e.key) - 1) as Grade, e.key !== '1');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!queue) return null;
  const back = () => go(deckId === 'all' ? '/decks' : `/deck/${deckId}`);

  if (!card) {
    const total = stats.ok + stats.ko;
    return (
      <div className="page study">
        <div className="card" style={{ textAlign: 'center', padding: 32 }}>
          <h1>{total ? 'Session terminée' : 'Rien à réviser'}</h1>
          {total > 0 ? (
            <p>
              {plural(total, 'réponse', 'réponses')} · {Math.round((stats.ok / total) * 100)} % de réussite
            </p>
          ) : (
            <p className="muted">Toutes les cartes sont à jour. Reviens plus tard, ou entraîne-toi librement.</p>
          )}
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn" onClick={back}>Retour</button>
            {deckId !== 'all' && <button className="btn primary" onClick={() => go(`/study/${deckId}?libre=1&t=${Date.now()}`)}>Entraînement libre</button>}
          </div>
        </div>
      </div>
    );
  }

  const fast = Date.now() - startedAt < 15_000;
  const isRight = picked.length === card.correct.length && picked.every((p) => card.correct.includes(p));
  const multi = card.correct.length > 1;

  return (
    <div className="page study">
      <div className="row">
        <button className="btn icon ghost" aria-label="Quitter" onClick={back}>
          <Icon name="close" />
        </button>
        <b style={{ flex: 1 }}>{title}</b>
        <span className="muted small">
          {idx + 1} / {queue.length} · ✓ {stats.ok} · ✗ {stats.ko}
        </span>
      </div>
      <div className="progress">
        <i style={{ width: `${(idx / queue.length) * 100}%` }} />
      </div>

      {isQcm ? (
        <div className="stack">
          <div className="flash" style={{ minHeight: 0 }}>
            <div>{card.front}</div>
            {multi && <div className="muted small">Plusieurs réponses possibles.</div>}
          </div>
          {card.options.map((o, i) => {
            const cls = shown ? (card.correct.includes(i) ? 'good' : picked.includes(i) ? 'wrong' : '') : picked.includes(i) ? 'sel' : '';
            return (
              <button
                key={i}
                className={`opt ${cls}`}
                disabled={shown}
                onClick={() => setPicked(multi ? (picked.includes(i) ? picked.filter((p) => p !== i) : [...picked, i]) : [i])}
              >
                <span className="letter">{L(i)}</span>
                <span>{o}</span>
              </button>
            );
          })}
          {shown && (
            <div className="explain">
              <b style={{ color: isRight ? 'var(--ok)' : 'var(--bad)' }}>{isRight ? 'Bonne réponse.' : `Réponse : ${card.correct.map(L).join(', ')}.`}</b>
              {card.explanation && <div style={{ marginTop: 6 }}>{card.explanation}</div>}
              {card.sourcePage && <SourceLink deckId={card.deckId} page={card.sourcePage} />}
            </div>
          )}
          {!shown ? (
            <button className="btn primary" disabled={!picked.length} onClick={() => setShown(true)}>
              Valider
            </button>
          ) : (
            <button className="btn primary" onClick={() => next(isRight ? (fast ? 3 : 2) : 0, isRight)}>
              Suivante
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="flash" onClick={() => setShown(true)} role="button" tabIndex={0}>
            <div>{card.front}</div>
            {shown ? (
              <div className="back">
                {card.back}
                {card.sourcePage && <SourceLink deckId={card.deckId} page={card.sourcePage} />}
              </div>
            ) : (
              <div className="muted small">Touche pour voir la réponse</div>
            )}
          </div>
          {shown ? (
            <div className="grades">
              {(['À revoir', 'Difficile', 'Bien', 'Facile'] as const).map((label, g) => (
                <button key={label} className={`btn g${g}`} onClick={() => next(g as Grade, g > 0)}>
                  {label}
                  <small>{preview(card, g as Grade)}</small>
                </button>
              ))}
            </div>
          ) : (
            <button className="btn primary" style={{ width: '100%', marginTop: 16 }} onClick={() => setShown(true)}>
              Afficher la réponse
            </button>
          )}
        </>
      )}
    </div>
  );
}

function SourceLink({ deckId, page }: { deckId: string; page: number }) {
  const [docId, setDocId] = useState<string | null>(null);
  useEffect(() => {
    void db.decks.get(deckId).then((d) => setDocId(d?.docId ?? null));
  }, [deckId]);
  if (!docId) return <div className="muted small" style={{ marginTop: 6 }}>Source : page {page}</div>;
  return (
    <div className="small" style={{ marginTop: 6 }}>
      <a href={`#/doc/${docId}?page=${page}`}>Voir la page {page} du cours</a>
    </div>
  );
}
