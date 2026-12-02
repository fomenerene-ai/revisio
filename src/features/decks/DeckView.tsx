// Détail d'un paquet : actions, statistiques rapides, liste et édition des cartes.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, deleteDeck, uid, type Card } from '../../lib/db';
import { newSrs } from '../../lib/srs';
import { exportDeckAnki, exportDeckJson } from '../../lib/transfer';
import { ConfirmDialog, Dialog, Icon, go, plural, relDate, toast } from '../../ui/kit';

const L = (i: number) => String.fromCharCode(65 + i);

export function DeckView({ deckId }: { deckId: string }) {
  const deck = useLiveQuery(() => db.decks.get(deckId), [deckId]);
  const cards = useLiveQuery(() => db.cards.where('deckId').equals(deckId).sortBy('createdAt'), [deckId]);
  const doc = useLiveQuery(async () => (deck?.docId ? db.docs.get(deck.docId) : undefined), [deck?.docId]);
  const exams = useLiveQuery(() => db.exams.where('deckId').equals(deckId).reverse().sortBy('ts'), [deckId]);
  const [edit, setEdit] = useState<Card | null>(null);
  const [del, setDel] = useState(false);
  // Réponses masquées par défaut : la liste sert aussi à se tester sans tricher.
  const [showAll, setShowAll] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setRevealed((r) => {
      const n = new Set(r);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (deck === undefined) return null;
  if (!deck) return <div className="page empty">Paquet introuvable.</div>;
  const now = Date.now();
  const due = cards?.filter((c) => c.due <= now).length ?? 0;
  const learned = cards?.filter((c) => c.reps > 0).length ?? 0;
  const isQcm = deck.kind === 'qcm';

  const blank = (): Card => ({
    ...newSrs(),
    id: '',
    deckId,
    front: '',
    back: '',
    options: isQcm ? ['', '', '', ''] : [],
    correct: isQcm ? [0] : [],
    explanation: '',
    sourcePage: null,
    createdAt: Date.now(),
  });

  return (
    <div className="page">
      <div className="head">
        <button className="btn icon ghost" aria-label="Retour" onClick={() => go('/decks')}>
          <Icon name="back" />
        </button>
        <div className={`ic ${isQcm ? 'c-violet' : 'c-orange'}`} style={{ width: 56, height: 56, borderRadius: 16, display: 'grid', placeItems: 'center' }}>
          <Icon name={isQcm ? 'check' : 'cards'} />
        </div>
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1>{deck.name}</h1>
          <div className="muted small">
            {isQcm ? 'QCM' : 'Flashcards'} · créé le {relDate(deck.createdAt)}
            {doc && (
              <>
                {' · source : '}
                <a href={`#/doc/${doc.id}`}>{doc.name}</a>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 16 }}>
        <button className="btn primary" disabled={!cards?.length} onClick={() => go(`/study/${deckId}`)}>
          <Icon name="play" /> Réviser {due ? `(${due})` : ''}
        </button>
        {isQcm && (
          <button className="btn" disabled={!cards?.length} onClick={() => go(`/exam/${deckId}`)}>
            <Icon name="timer" /> Mode examen
          </button>
        )}
        <button className="btn" onClick={() => setEdit(blank())}>
          <Icon name="plus" /> Ajouter
        </button>
        <span className="spacer" />
        <button className="btn" onClick={() => exportDeckJson(deckId)}><Icon name="share" /> Partager</button>
        <button className="btn" onClick={() => exportDeckAnki(deckId)}><Icon name="download" /> Anki</button>
        <button className="btn icon danger" aria-label="Supprimer le paquet" onClick={() => setDel(true)}><Icon name="trash" /></button>
      </div>

      <div className="grid cols-4" style={{ marginBottom: 8 }}>
        <div className="card kpi"><div className="ic c-violet"><Icon name="layers" /></div><div><b>{cards?.length ?? 0}</b><span>{isQcm ? 'questions' : 'cartes'}</span></div></div>
        <div className="card kpi"><div className="ic c-coral"><Icon name="calendar" /></div><div><b>{due}</b><span>à revoir maintenant</span></div></div>
        <div className="card kpi"><div className="ic c-mint"><Icon name="ok" /></div><div><b>{learned}</b><span>déjà vues</span></div></div>
        {isQcm && (
          <div className="card kpi">
            <div className="ic c-sun"><Icon name="trophy" /></div>
            <div>
              <b>{exams?.[0] ? `${((exams[0].score / exams[0].total) * 20).toFixed(1)}/20` : '-'}</b>
              <span>dernier examen{exams?.length ? ` (${plural(exams.length, 'essai', 'essais')})` : ''}</span>
            </div>
          </div>
        )}
      </div>

      <h2>
        {isQcm ? 'Questions' : 'Cartes'} <span className="count">{cards?.length ?? 0}</span>
        <span className="spacer" />
        <button className={`btn ${showAll ? 'soft' : ''}`} style={{ fontSize: 15 }} onClick={() => (setShowAll((v) => !v), setRevealed(new Set()))}>
          <Icon name={showAll ? 'close' : 'ok'} /> {showAll ? 'Masquer les réponses' : 'Afficher les réponses'}
        </button>
      </h2>
      {!showAll && !!cards?.length && <p className="muted small" style={{ marginTop: -6 }}>Les réponses sont masquées. Touche une {isQcm ? 'question' : 'carte'} pour voir la sienne.</p>}
      <div className="stack">
        {cards?.map((c, i) => {
          const open = showAll || revealed.has(c.id);
          return (
          <div key={c.id} className="card" role="button" tabIndex={0} aria-expanded={open} style={{ cursor: 'pointer' }} onClick={() => toggle(c.id)} onKeyDown={(e) => e.key === 'Enter' && toggle(c.id)}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <span className="q-num">{i + 1}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{c.front}</div>
                {isQcm ? (
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {c.options.map((o, k) => {
                      const good = open && c.correct.includes(k);
                      return (
                        <li key={k} style={{ color: good ? 'var(--ok)' : undefined, fontWeight: good ? 800 : 600 }}>
                          {L(k)}. {o}
                        </li>
                      );
                    })}
                  </ul>
                ) : open ? (
                  <div className="muted" style={{ marginTop: 4 }}>{c.back}</div>
                ) : (
                  <div className="muted small" style={{ marginTop: 4 }}>Réponse masquée</div>
                )}
                {isQcm && open && c.explanation && <div className="muted small" style={{ marginTop: 6 }}>{c.explanation}</div>}
              </div>
              {c.sourcePage && <span className="tag">p. {c.sourcePage}</span>}
              <button className="btn icon ghost" aria-label={`Modifier ${isQcm ? 'la question' : 'la carte'} ${i + 1}`} onClick={(e) => (e.stopPropagation(), setEdit(c))}>
                <Icon name="edit" />
              </button>
            </div>
          </div>
          );
        })}
      </div>

      {edit && <CardEditor card={edit} isQcm={isQcm} onClose={() => setEdit(null)} />}
      <ConfirmDialog
        open={del}
        title="Supprimer ce paquet ?"
        text="Les cartes, la progression et les résultats d'examen seront supprimés."
        confirm="Supprimer"
        onClose={() => setDel(false)}
        onConfirm={async () => {
          await deleteDeck(deckId);
          toast('Paquet supprimé.', 'ok');
          go('/decks');
        }}
      />
    </div>
  );
}

function CardEditor({ card, isQcm, onClose }: { card: Card; isQcm: boolean; onClose: () => void }) {
  const [c, setC] = useState<Card>(card);
  const isNew = !card.id;
  const valid = c.front.trim() && (isQcm ? c.options.filter((o) => o.trim()).length >= 2 && c.correct.length > 0 : c.back.trim());

  const save = async () => {
    const options = isQcm ? c.options.map((o) => o.trim()) : [];
    const keep = options.map((o, i) => (o ? i : -1)).filter((i) => i >= 0);
    const remap = new Map(keep.map((old, nw) => [old, nw]));
    const correct = c.correct.filter((i) => remap.has(i)).map((i) => remap.get(i) ?? 0);
    const final: Card = {
      ...c,
      id: c.id || uid(),
      front: c.front.trim(),
      options: options.filter(Boolean),
      correct,
      back: isQcm ? correct.map((i) => options.filter(Boolean)[i]).join(' ; ') : c.back.trim(),
    };
    await db.cards.put(final);
    onClose();
  };

  return (
    <Dialog open onClose={onClose}>
      <h3>{isNew ? 'Nouvelle' : 'Modifier'} {isQcm ? 'question' : 'carte'}</h3>
      <label className="field">
        {isQcm ? 'Question' : 'Recto'}
        <textarea className="input" value={c.front} onChange={(e) => setC({ ...c, front: e.target.value })} />
      </label>
      {isQcm ? (
        <>
          <div className="muted small">Coche la ou les bonnes réponses.</div>
          {c.options.map((o, i) => (
            <div key={i} className="row" style={{ flexWrap: 'nowrap' }}>
              <input
                type="checkbox"
                style={{ width: 24, height: 24 }}
                aria-label={`Proposition ${L(i)} correcte`}
                checked={c.correct.includes(i)}
                onChange={(e) => setC({ ...c, correct: e.target.checked ? [...c.correct, i].sort() : c.correct.filter((k) => k !== i) })}
              />
              <input className="input" value={o} placeholder={`Proposition ${L(i)}`} onChange={(e) => setC({ ...c, options: c.options.map((x, k) => (k === i ? e.target.value : x)) })} />
            </div>
          ))}
          {c.options.length < 8 && (
            <button className="btn" onClick={() => setC({ ...c, options: [...c.options, ''] })}>+ Proposition</button>
          )}
          <label className="field">
            Explication
            <textarea className="input" value={c.explanation} onChange={(e) => setC({ ...c, explanation: e.target.value })} />
          </label>
        </>
      ) : (
        <label className="field">
          Verso
          <textarea className="input" value={c.back} onChange={(e) => setC({ ...c, back: e.target.value })} />
        </label>
      )}
      <div className="dlg-actions">
        {!isNew && (
          <button
            className="btn danger"
            style={{ marginRight: 'auto' }}
            onClick={async () => {
              await db.cards.delete(c.id);
              onClose();
            }}
          >
            Supprimer
          </button>
        )}
        <button className="btn" onClick={onClose}>Annuler</button>
        <button className="btn primary" disabled={!valid} onClick={save}>Enregistrer</button>
      </div>
    </Dialog>
  );
}
