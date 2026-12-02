// Révision espacée : flashcards (4 boutons) et questions de QCM (note automatique).
import { useEffect, useState } from 'react';
import { db, type Card } from '../../lib/db';
import { preview, schedule, type Grade } from '../../lib/srs';
import { shuffle } from '../../lib/text';
import { Confetti, EmptyArt, Icon, go, plural } from '../../ui/kit';
import { t } from '../../i18n';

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
        setTitle(t('Toutes les révisions'));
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
    const pct = total ? Math.round((stats.ok / total) * 100) : 0;
    return (
      <div className="page study">
        {total > 0 && pct >= 60 && <Confetti />}
        <div className="card result">
          {total > 0 ? (
            <>
              <div className="ring lg" style={{ ['--p' as string]: pct, ['--c' as string]: pct >= 60 ? 'var(--ok)' : 'var(--warn)' }}>
                <div>
                  <b>{pct} %</b>
                  <span>{t('réussite')}</span>
                </div>
              </div>
              <h1>{pct >= 80 ? t('Excellent travail !') : pct >= 60 ? t('Bien joué !') : t('Session terminée')}</h1>
              <p className="muted" style={{ margin: 0 }}>
                {t('{total} · {ok} justes · {ko} à retravailler. Les cartes ratées reviendront bientôt.', { total: plural(total, 'réponse', 'réponses'), ok: stats.ok, ko: stats.ko })}
              </p>
            </>
          ) : (
            <>
              <EmptyArt kind="done" />
              <h1>{t('Tout est à jour')}</h1>
              <p className="muted" style={{ margin: 0 }}>{t("Aucune carte à revoir pour l'instant. Reviens plus tard, ou entraîne-toi librement.")}</p>
            </>
          )}
          <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
            <button className="btn" onClick={back}>{t('Retour')}</button>
            {deckId !== 'all' && (
              <button className="btn primary" onClick={() => go(`/study/${deckId}?libre=1&t=${Date.now()}`)}>
                <Icon name="refresh" /> {t('Entraînement libre')}
              </button>
            )}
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
      <div className="study-top">
        <button className="btn icon ghost" aria-label={t('Quitter')} onClick={back}>
          <Icon name="close" />
        </button>
        <b>{title}</b>
        <span className="score-pill" aria-label={t('{ok} justes, {ko} fausses', { ok: stats.ok, ko: stats.ko })}>
          <span className="g">✓ {stats.ok}</span>
          <span className="r">✗ {stats.ko}</span>
          <span className="muted">{idx + 1}/{queue.length}</span>
        </span>
      </div>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={idx}>
        <i style={{ width: `${Math.max(3, (idx / queue.length) * 100)}%` }} />
      </div>

      {isQcm ? (
        <div className="stack">
          <div className="q-card">
            <span className="tag" style={{ margin: '0 0 10px' }}>{multi ? t('Plusieurs réponses possibles') : t('Une seule réponse')}</span>
            <div>{card.front}</div>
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
            <div className={`explain ${isRight ? 'good' : 'bad'}`}>
              <span className="ic"><Icon name={isRight ? 'check' : 'close'} /></span>
              <div>
                <b>{isRight ? t('Bonne réponse !') : t('Pas tout à fait. Réponse : {r}', { r: card.correct.map(L).join(', ') })}</b>
                {card.explanation && <div style={{ marginTop: 4 }}>{card.explanation}</div>}
                {card.sourcePage && <SourceLink deckId={card.deckId} page={card.sourcePage} />}
              </div>
            </div>
          )}
          <div className="sticky-foot">
            {!shown ? (
              <button className="btn primary lg block" disabled={!picked.length} onClick={() => setShown(true)}>
                {t('Valider')}
              </button>
            ) : (
              <button className={`btn lg block ${isRight ? 'primary' : 'sun'}`} onClick={() => next(isRight ? (fast ? 3 : 2) : 0, isRight)}>
                {t('Continuer')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div key={idx} className={`flip ${shown ? 'shown' : ''}`} onClick={() => setShown(true)} role="button" tabIndex={0} aria-label={shown ? t('Réponse affichée') : t('Retourner la carte')}>
            <div className="flip-inner">
              <div className="face front">
                <span className="tag lbl">{t('Question')}</span>
                <div>{card.front}</div>
                <div className="hint">{t('Touche la carte ou appuie sur')} <kbd>{t('Espace')}</kbd></div>
              </div>
              <div className="face back">
                <span className="tag done lbl">{t('Réponse')}</span>
                <div className="muted small" style={{ fontWeight: 700 }}>{card.front}</div>
                <div>{card.back}</div>
                {card.sourcePage && <SourceLink deckId={card.deckId} page={card.sourcePage} />}
              </div>
            </div>
          </div>
          {shown ? (
            <>
              <div className="grades">
                {[t('À revoir'), t('Difficile'), t('Bien'), t('Facile')].map((label, g) => (
                  <button key={label} className={`btn g${g}`} onClick={() => next(g as Grade, g > 0)}>
                    {label}
                    <small>{preview(card, g as Grade)}</small>
                  </button>
                ))}
              </div>
              <p className="muted tiny" style={{ textAlign: 'center' }}>{t('Raccourcis :')} <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> <kbd>4</kbd></p>
            </>
          ) : (
            <button className="btn primary lg block" style={{ marginTop: 20 }} onClick={() => setShown(true)}>
              {t('Afficher la réponse')}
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
    <div className="small" style={{ marginTop: 6 }} onClick={(e) => e.stopPropagation()}>
      <a href={`#/doc/${docId}?page=${page}`}>📖 {t('Voir la page {n} du cours', { n: page })}</a>
    </div>
  );
}
