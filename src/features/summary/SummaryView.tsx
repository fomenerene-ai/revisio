// Résumés d'un cours : génération en direct (court ou fiche, français ou anglais), lecture, export.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { db, type Lang, type SummaryKind } from '../../lib/db';
import { generateSummary } from '../../lib/ai';
import { download, safeName } from '../../lib/transfer';
import { ConfirmDialog, Icon, go, toast } from '../../ui/kit';
import { Markdown, toPlain } from '../../ui/markdown';
import { LANG_LABEL, getLang, locale, t, tk } from '../../i18n';

const KIND_LABEL: Record<SummaryKind, string> = { court: tk('Résumé court'), fiche: tk('Fiche de révision') };

export function SummaryView({ docId, selected }: { docId: string; selected: string | null }) {
  const doc = useLiveQuery(() => db.docs.get(docId), [docId]);
  const list = useLiveQuery(() => db.summaries.where('docId').equals(docId).reverse().sortBy('createdAt'), [docId]);
  const [kind, setKind] = useState<SummaryKind>('fiche');
  const [lang, setLang] = useState<Lang>(getLang());
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [live, setLive] = useState('');
  const [del, setDel] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const current = list?.find((s) => s.id === selected) ?? list?.[0];
  const showForm = creating || (list !== undefined && !list.length);

  const run = async () => {
    abort.current = new AbortController();
    setBusy(t('Préparation…'));
    setLive('');
    try {
      const s = await generateSummary({
        docId,
        kind,
        lang,
        onText: setLive,
        onProgress: setBusy,
        signal: abort.current.signal,
      });
      toast(t('Résumé enregistré.'), 'ok');
      setCreating(false);
      go(`/summary/${docId}?id=${s.id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error', 8000);
    } finally {
      setBusy(null);
      setLive('');
      abort.current = null;
    }
  };

  const copy = async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(toPlain(current.markdown));
      toast(t('Résumé copié.'), 'ok');
    } catch {
      toast(t('Copie impossible sur cet appareil.'), 'error');
    }
  };

  const printPdf = () => {
    if (!current) return;
    const old = document.title;
    document.title = safeName(current.title);
    window.print();
    document.title = old;
  };

  if (doc === undefined) return null;
  if (!doc) return <div className="page empty">{t('Document introuvable.')}</div>;

  return (
    <div className="page summary-page">
      <div className="head no-print">
        <button className="btn icon ghost" aria-label={t('Retour au cours')} onClick={() => go(`/doc/${docId}`)}>
          <Icon name="back" />
        </button>
        <div className="kpi" style={{ flex: 1, minWidth: 220 }}>
          <div className="ic c-sky"><Icon name="book" /></div>
          <div>
            <h1 style={{ margin: 0 }}>{t('Résumés')}</h1>
            <span>{doc.name}</span>
          </div>
        </div>
        {!showForm && (
          <button className="btn primary" onClick={() => setCreating(true)}>
            <Icon name="sparkle" /> {t('Nouveau résumé')}
          </button>
        )}
      </div>

      {showForm && (
        <div className="card stack no-print" style={{ marginBottom: 18 }}>
          {busy ? (
            <>
              <div className="row">
                <div className="spin" aria-hidden="true" style={{ width: 28, height: 28, borderWidth: 3 }} />
                <b style={{ flex: 1 }}>{busy}</b>
                <button className="btn" onClick={() => abort.current?.abort()}>{t('Annuler')}</button>
              </div>
              {live ? (
                <div className="paper live"><Markdown source={live} /></div>
              ) : (
                <p className="muted small" style={{ margin: 0 }}>{t('Claude lit tout le cours. Le résumé s’affichera ici au fur et à mesure.')}</p>
              )}
            </>
          ) : (
            <>
              <b style={{ fontSize: 18 }}>{t('Résumer tout le cours')}</b>
              <div className="row" style={{ alignItems: 'flex-start', gap: 24 }}>
                <div className="stack" style={{ gap: 6 }}>
                  <span className="muted small" style={{ fontWeight: 700 }}>{t('Format')}</span>
                  <div className="seg" role="radiogroup" aria-label={t('Format')}>
                    {(['fiche', 'court'] as SummaryKind[]).map((k) => (
                      <button key={k} role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
                        <Icon name={k === 'fiche' ? 'layers' : 'note'} /> {t(KIND_LABEL[k])}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="stack" style={{ gap: 6 }}>
                  <span className="muted small" style={{ fontWeight: 700 }}>{t('Langue du résumé')}</span>
                  <div className="seg" role="radiogroup" aria-label={t('Langue du résumé')}>
                    {(['fr', 'en'] as Lang[]).map((l) => (
                      <button key={l} role="radio" aria-checked={lang === l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>
                        {LANG_LABEL[l]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {kind === 'fiche'
                  ? t('Fiche structurée comme le cours : notions clés, définitions, points à retenir, avec les pages.')
                  : t('Quelques paragraphes qui donnent l’essentiel du cours.')}
              </p>
              <div className="row">
                <button className="btn primary" disabled={doc.kind === 'image'} onClick={run}>
                  <Icon name="sparkle" /> {t('Générer le résumé')}
                </button>
                {!!list?.length && <button className="btn ghost" onClick={() => setCreating(false)}>{t('Annuler')}</button>}
              </div>
              {doc.kind === 'image' && <p className="muted small" style={{ margin: 0 }}>{t('Une image ne contient pas de texte à résumer.')}</p>}
            </>
          )}
        </div>
      )}

      {!!list?.length && (
        <>
          <div className="chips no-print">
            {list.map((s) => (
              <button key={s.id} className={`chip ${s.id === current?.id ? 'on' : ''}`} onClick={() => go(`/summary/${docId}?id=${s.id}`)}>
                {t(KIND_LABEL[s.kind])} · {s.lang.toUpperCase()} · {new Date(s.createdAt).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}
              </button>
            ))}
          </div>

          {current && (
            <>
              <div className="row no-print" style={{ marginBottom: 12 }}>
                <button className="btn" onClick={printPdf}><Icon name="download" /> {t('Exporter en PDF')}</button>
                <button className="btn" onClick={() => download(new Blob([current.markdown], { type: 'text/markdown' }), `${safeName(current.title)}.md`)}>
                  <Icon name="file" /> {t('Markdown (.md)')}
                </button>
                <button className="btn" onClick={copy}><Icon name="note" /> {t('Copier')}</button>
                <span className="spacer" />
                <button className="btn icon danger" aria-label={t('Supprimer ce résumé')} onClick={() => setDel(true)}><Icon name="trash" /></button>
              </div>
              <article className="paper print-area">
                <div className="paper-meta">
                  {doc.name} · {t(KIND_LABEL[current.kind])} · {new Date(current.createdAt).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })}
                </div>
                <Markdown source={current.markdown} />
              </article>
            </>
          )}
        </>
      )}

      <ConfirmDialog
        open={del}
        title={t('Supprimer ce résumé ?')}
        text={t('Le résumé sera supprimé définitivement. Le cours n’est pas touché.')}
        confirm={t('Supprimer')}
        onClose={() => setDel(false)}
        onConfirm={async () => {
          if (current) await db.summaries.delete(current.id);
          setDel(false);
          go(`/summary/${docId}`);
        }}
      />
    </div>
  );
}
