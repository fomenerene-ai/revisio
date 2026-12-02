// Paramètres de génération d'un QCM ou d'un paquet de flashcards par Claude.
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DeckKind } from '../../lib/db';
import { generateDeck, type Difficulty } from '../../lib/ai';
import { Dialog, Icon, go, toast } from '../../ui/kit';

export function GenerateDialog(props: {
  docId: string | null;
  initialKind?: DeckKind;
  initialFrom?: number;
  initialTo?: number;
  onClose: () => void;
}) {
  const doc = useLiveQuery(() => (props.docId ? db.docs.get(props.docId) : undefined), [props.docId]);
  const hlCount = useLiveQuery(
    () => (props.docId ? db.highlights.where('docId').equals(props.docId).count() : 0),
    [props.docId],
  );
  const [kind, setKind] = useState<DeckKind>(props.initialKind ?? 'qcm');
  const [count, setCount] = useState(15);
  const [difficulty, setDifficulty] = useState<Difficulty>('moyen');
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [onlyHl, setOnlyHl] = useState(false);
  const [multi, setMulti] = useState(false);
  const [instr, setInstr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!doc) return;
    setFrom(props.initialFrom ?? 1);
    setTo(props.initialTo ?? doc.pageCount);
    if (props.initialKind) setKind(props.initialKind);
  }, [doc, props.initialFrom, props.initialTo, props.initialKind]);

  const run = async () => {
    if (!doc) return;
    abort.current = new AbortController();
    setBusy('Préparation…');
    try {
      const deck = await generateDeck({
        docId: doc.id,
        kind,
        count,
        difficulty,
        fromPage: from,
        toPage: to,
        onlyHighlights: onlyHl,
        multipleAnswers: multi,
        instructions: instr,
        folderId: doc.folderId,
        onProgress: setBusy,
        signal: abort.current.signal,
      });
      const n = await db.cards.where('deckId').equals(deck.id).count();
      toast(`« ${deck.name} » créé : ${n} ${kind === 'qcm' ? 'questions' : 'cartes'}.`, 'ok');
      props.onClose();
      go(`/deck/${deck.id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error', 8000);
    } finally {
      setBusy(null);
      abort.current = null;
    }
  };

  const unit = doc?.kind === 'pdf' ? 'Pages' : 'Sections';
  return (
    <Dialog open={!!props.docId} onClose={() => (busy ? abort.current?.abort() : props.onClose())}>
      <div className="kpi">
        <div className="ic c-violet"><Icon name="sparkle" /></div>
        <div>
          <h3 style={{ margin: 0 }}>Générer avec Claude</h3>
          {doc && <span>{doc.name}</span>}
        </div>
      </div>
      {busy ? (
        <div className="gen-wait">
          <div className="orb" aria-hidden="true"><Icon name="sparkle" /></div>
          <b style={{ fontSize: 18 }}>{busy}</b>
          <div className="muted small">Claude lit ton cours et rédige les questions. Compte une à deux minutes, garde l'app ouverte.</div>
          <button className="btn" onClick={() => abort.current?.abort()}>
            Annuler
          </button>
        </div>
      ) : (
        <>
          <div className="seg" role="radiogroup" aria-label="Type" style={{ alignSelf: 'flex-start' }}>
            <button role="radio" aria-checked={kind === 'qcm'} className={kind === 'qcm' ? 'on' : ''} onClick={() => setKind('qcm')}>
              <Icon name="check" /> QCM
            </button>
            <button role="radio" aria-checked={kind === 'flash'} className={kind === 'flash' ? 'on' : ''} onClick={() => setKind('flash')}>
              <Icon name="cards" /> Flashcards
            </button>
          </div>
          <div className="row">
            <label className="field" style={{ flex: 1 }}>
              Nombre
              <input className="input" type="number" min={1} max={100} value={count} onChange={(e) => setCount(Math.max(1, Math.min(100, +e.target.value || 1)))} />
            </label>
            <label className="field" style={{ flex: 1 }}>
              Difficulté
              <select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
                <option value="facile">Facile</option>
                <option value="moyen">Moyen</option>
                <option value="difficile">Difficile</option>
              </select>
            </label>
          </div>
          {doc && doc.kind !== 'image' && (
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                {unit} de
                <input className="input" type="number" min={1} max={doc.pageCount} value={from} onChange={(e) => setFrom(+e.target.value || 1)} />
              </label>
              <label className="field" style={{ flex: 1 }}>
                à
                <input className="input" type="number" min={1} max={doc.pageCount} value={to} onChange={(e) => setTo(+e.target.value || 1)} />
              </label>
            </div>
          )}
          {doc?.kind === 'image' && <p className="muted small">Les images ne contiennent pas de texte exploitable. Importe plutôt un PDF.</p>}
          <label className="check">
            <input type="checkbox" checked={onlyHl} disabled={!hlCount} onChange={(e) => setOnlyHl(e.target.checked)} />
            Seulement mes surlignages ({hlCount ?? 0})
          </label>
          {kind === 'qcm' && (
            <label className="check">
              <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} />
              Autoriser plusieurs bonnes réponses
            </label>
          )}
          <label className="field">
            Consignes (facultatif)
            <textarea className="input" placeholder="Ex. : insiste sur les dates, formules et définitions du chapitre 2" value={instr} onChange={(e) => setInstr(e.target.value)} />
          </label>
          <div className="dlg-actions">
            <button className="btn" onClick={props.onClose}>
              Annuler
            </button>
            <button className="btn primary" disabled={!doc || doc.kind === 'image'} onClick={run}>
              <Icon name="sparkle" /> Générer
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
