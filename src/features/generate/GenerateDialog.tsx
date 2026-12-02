// Paramètres de génération d'un QCM ou d'un paquet de flashcards par Claude.
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DeckKind, type Lang } from '../../lib/db';
import { LANG_LABEL, getLang, t } from '../../i18n';
import { generateDeck, type Difficulty } from '../../lib/ai';
import { Dialog, Icon, go, plural, toast } from '../../ui/kit';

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
  const [lang, setLang] = useState<Lang>(getLang());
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
    setBusy(t('Préparation…'));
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
        lang,
        folderId: doc.folderId,
        onProgress: setBusy,
        signal: abort.current.signal,
      });
      const n = await db.cards.where('deckId').equals(deck.id).count();
      toast(t('« {name} » créé : {n}.', { name: deck.name, n: kind === 'qcm' ? plural(n, 'question', 'questions') : plural(n, 'carte', 'cartes') }), 'ok');
      props.onClose();
      go(`/deck/${deck.id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error', 8000);
    } finally {
      setBusy(null);
      abort.current = null;
    }
  };

  return (
    <Dialog open={!!props.docId} onClose={() => (busy ? abort.current?.abort() : props.onClose())}>
      <div className="kpi">
        <div className="ic c-violet"><Icon name="sparkle" /></div>
        <div>
          <h3 style={{ margin: 0 }}>{t('Générer avec Claude')}</h3>
          {doc && <span>{doc.name}</span>}
        </div>
      </div>
      {busy ? (
        <div className="gen-wait">
          <div className="orb" aria-hidden="true"><Icon name="sparkle" /></div>
          <b style={{ fontSize: 18 }}>{busy}</b>
          <div className="muted small">{t("Claude lit ton cours et rédige les questions. Compte une à deux minutes, garde l'app ouverte.")}</div>
          <button className="btn" onClick={() => abort.current?.abort()}>
            {t('Annuler')}
          </button>
        </div>
      ) : (
        <>
          <div className="seg" role="radiogroup" aria-label={t('Type')} style={{ alignSelf: 'flex-start' }}>
            <button role="radio" aria-checked={kind === 'qcm'} className={kind === 'qcm' ? 'on' : ''} onClick={() => setKind('qcm')}>
              <Icon name="check" /> {t('QCM')}
            </button>
            <button role="radio" aria-checked={kind === 'flash'} className={kind === 'flash' ? 'on' : ''} onClick={() => setKind('flash')}>
              <Icon name="cards" /> {t('Flashcards')}
            </button>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <span className="muted small" style={{ fontWeight: 700 }}>{t('Langue des questions')}</span>
            <div className="seg" role="radiogroup" aria-label={t('Langue des questions')} style={{ alignSelf: 'flex-start' }}>
              {(['fr', 'en'] as Lang[]).map((l) => (
                <button key={l} role="radio" aria-checked={lang === l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>
                  {LANG_LABEL[l]}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            <label className="field" style={{ flex: 1 }}>
              {t('Nombre')}
              <input className="input" type="number" min={1} max={100} value={count} onChange={(e) => setCount(Math.max(1, Math.min(100, +e.target.value || 1)))} />
            </label>
            <label className="field" style={{ flex: 1 }}>
              {t('Difficulté')}
              <select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
                <option value="facile">{t('Facile')}</option>
                <option value="moyen">{t('Moyen')}</option>
                <option value="difficile">{t('Difficile')}</option>
              </select>
            </label>
          </div>
          {doc && doc.kind !== 'image' && (
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                {doc.kind === 'pdf' ? t('Pages de') : t('Sections de')}
                <input className="input" type="number" min={1} max={doc.pageCount} value={from} onChange={(e) => setFrom(+e.target.value || 1)} />
              </label>
              <label className="field" style={{ flex: 1 }}>
                {t('à')}
                <input className="input" type="number" min={1} max={doc.pageCount} value={to} onChange={(e) => setTo(+e.target.value || 1)} />
              </label>
            </div>
          )}
          {doc?.kind === 'image' && <p className="muted small">{t('Les images ne contiennent pas de texte exploitable. Importe plutôt un PDF.')}</p>}
          <label className="check">
            <input type="checkbox" checked={onlyHl} disabled={!hlCount} onChange={(e) => setOnlyHl(e.target.checked)} />
            Seulement mes surlignages ({hlCount ?? 0})
          </label>
          {kind === 'qcm' && (
            <label className="check">
              <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} />
              {t('Autoriser plusieurs bonnes réponses')}
            </label>
          )}
          <label className="field">
            Consignes (facultatif)
            <textarea className="input" placeholder={t('Ex. : insiste sur les dates, formules et définitions du chapitre 2')} value={instr} onChange={(e) => setInstr(e.target.value)} />
          </label>
          <div className="dlg-actions">
            <button className="btn" onClick={props.onClose}>
              {t('Annuler')}
            </button>
            <button className="btn primary" disabled={!doc || doc.kind === 'image'} onClick={run}>
              <Icon name="sparkle" /> {t('Générer')}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
