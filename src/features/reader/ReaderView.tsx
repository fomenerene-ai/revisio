// Lecteur : PDF (rendu fidèle), DOCX/TXT/MD (texte), images. Surlignage, notes, carte rapide.
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { db, uid, type Highlight, type HighlightColor } from '../../lib/db';
import { openPdf } from '../../lib/pdf';
import { newSrs } from '../../lib/srs';
import { Icon, PromptDialog, go, toast } from '../../ui/kit';
import { GenerateDialog } from '../generate/GenerateDialog';
import { PdfPages } from './PdfView';
import { markSegments, toPageRects } from './highlight';
import { t, tk } from '../../i18n';

const COLORS: HighlightColor[] = ['yellow', 'green', 'blue', 'pink'];
const COLOR_NAME: Record<HighlightColor, string> = { yellow: tk('jaune'), green: tk('vert'), blue: tk('bleu'), pink: tk('rose') };

interface Pending {
  page: number;
  text: string;
  rects: Highlight['rects'];
  para?: number;
  x: number;
  y: number;
}

export function ReaderView({ docId, startPage }: { docId: string; startPage: number | null }) {
  const doc = useLiveQuery(() => db.docs.get(docId), [docId]);
  const blob = useLiveQuery(async () => (await db.blobs.get(docId))?.blob ?? null, [docId]);
  const pages = useLiveQuery(() => db.pages.where('docId').equals(docId).sortBy('page'), [docId]);
  const highlights = useLiveQuery(() => db.highlights.where('docId').equals(docId).toArray(), [docId]) ?? [];

  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [base, setBase] = useState<{ w: number; h: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(1);
  const [side, setSide] = useState(window.innerWidth > 900);
  const [pending, setPending] = useState<Pending | null>(null);
  const [active, setActive] = useState<Highlight | null>(null);
  const [cardFrom, setCardFrom] = useState<Pending | null>(null);
  const [gen, setGen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const jumped = useRef(false);

  // Ouverture du PDF
  useEffect(() => {
    if (!blob || doc?.kind !== 'pdf') return;
    let alive = true;
    let opened: PDFDocumentProxy | null = null;
    (async () => {
      try {
        opened = await openPdf(await blob.arrayBuffer());
        const p1 = await opened.getPage(1);
        const v = p1.getViewport({ scale: 1 });
        if (!alive) return;
        setBase({ w: v.width, h: v.height });
        setPdf(opened);
      } catch {
        toast(t('Impossible d’ouvrir ce PDF.'), 'error');
      }
    })();
    return () => {
      alive = false;
      void opened?.loadingTask.destroy();
    };
  }, [blob, doc?.kind]);

  useEffect(() => {
    void db.docs.update(docId, { lastOpenedAt: Date.now() });
  }, [docId]);

  // Largeur disponible
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.min(el.clientWidth - 16, 1000)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  const scrollToPage = useCallback((n: number) => {
    const el = scrollRef.current?.querySelector(`[data-page="${n}"]`);
    el?.scrollIntoView({ block: 'start' });
  }, []);

  // Reprise de lecture ou saut demandé (?page=)
  useEffect(() => {
    if (jumped.current || !doc || width <= 0) return;
    if (doc.kind === 'pdf' && !pdf) return;
    if (doc.kind !== 'pdf' && !pages) return;
    jumped.current = true;
    const target = startPage ?? doc.lastPage ?? 1;
    if (target > 1) setTimeout(() => scrollToPage(target), 60);
  }, [doc, pdf, pages, width, startPage, scrollToPage]);

  const onVisible = useCallback(
    (n: number) => {
      setPage(n);
      void db.docs.update(docId, { lastPage: n });
    },
    [docId],
  );

  // Texte : page visible
  useEffect(() => {
    if (!doc || doc.kind === 'pdf') return;
    const root = scrollRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && onVisible(Number((e.target as HTMLElement).dataset.page))),
      { root, threshold: 0.1 },
    );
    root.querySelectorAll('[data-page]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [doc, pages, onVisible]);

  // Détection de la sélection
  const readSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return setPending(null);
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (text.length < 2) return setPending(null);
    const range = sel.getRangeAt(0);
    const startEl = (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement) as Element | null;
    const box = range.getBoundingClientRect();
    const pos = { x: Math.min(box.left + box.width / 2 - 120, window.innerWidth - 260), y: Math.max(box.top - 56, 8) };
    const pageEl = startEl?.closest('.pdf-page') as HTMLElement | null;
    if (pageEl) {
      const pr = pageEl.getBoundingClientRect();
      const rects = toPageRects(Array.from(range.getClientRects()), pr);
      setPending({ page: Number(pageEl.dataset.page), text, rects, ...pos });
      return;
    }
    const p = startEl?.closest('p[data-para]') as HTMLElement | null;
    if (p) {
      const endEl = (range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement) as Element | null;
      if (endEl?.closest('p[data-para]') !== p) {
        setPending(null);
        toast(t('Sélectionne un passage à l’intérieur d’un seul paragraphe.'), 'info', 2500);
        return;
      }
      const raw = sel.toString().trim();
      setPending({ page: Number(p.dataset.pg), para: Number(p.dataset.para), text: raw, rects: [], ...pos });
      return;
    }
    setPending(null);
  }, []);

  useEffect(() => {
    let t: number | undefined;
    const onChange = () => {
      window.clearTimeout(t);
      t = window.setTimeout(readSelection, 350);
    };
    document.addEventListener('selectionchange', onChange);
    return () => {
      document.removeEventListener('selectionchange', onChange);
      window.clearTimeout(t);
    };
  }, [readSelection]);

  const saveHighlight = async (color: HighlightColor, withNote = false) => {
    if (!pending) return;
    const h: Highlight = {
      id: uid(),
      docId,
      page: pending.page,
      color,
      text: pending.text,
      note: '',
      rects: pending.rects,
      para: pending.para,
      createdAt: Date.now(),
    };
    await db.highlights.add(h);
    window.getSelection()?.removeAllRanges();
    setPending(null);
    if (withNote) {
      setActive(h);
      setSide(true);
    }
  };

  const addCard = async (front: string) => {
    if (!cardFrom || !doc) return;
    const name = `${t('Mes cartes')} · ${doc.name}`;
    let deck = await db.decks.where('docId').equals(docId).filter((d) => d.kind === 'flash' && d.name === name).first();
    if (!deck) {
      deck = { id: uid(), name, kind: 'flash', folderId: doc.folderId, docId, tags: [...doc.tags], createdAt: Date.now() };
      await db.decks.add(deck);
    }
    await db.cards.add({
      ...newSrs(),
      id: uid(),
      deckId: deck.id,
      front,
      back: cardFrom.text,
      options: [],
      correct: [],
      explanation: '',
      sourcePage: cardFrom.page,
      createdAt: Date.now(),
    });
    toast(t('Carte ajoutée à « {name} ».', { name }), 'ok');
    setCardFrom(null);
  };

  const sortedHl = useMemo(() => [...highlights].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt), [highlights]);

  if (doc === undefined) return null;
  if (doc === null || !doc) {
    return (
      <div className="page empty">
        Document introuvable. <button className="btn" onClick={() => go('/library')}>{t('Retour')}</button>
      </div>
    );
  }

  const textPages = (pages ?? []).map((p) => ({ page: p.page, paras: p.text.split(/\n\n+/) }));

  return (
    <div className="reader">
      <div className="reader-bar">
        <button className="btn icon ghost" aria-label={t('Retour')} onClick={() => history.length > 1 ? history.back() : go(doc.folderId ? `/library?folder=${doc.folderId}` : '/library')}>
          <Icon name="back" />
        </button>
        <span className="title">{doc.name}</span>
        <span className="spacer" />
        {doc.kind !== 'image' && (
          <form
            className="pager"
            onSubmit={(e) => {
              e.preventDefault();
              const v = Number(new FormData(e.currentTarget).get('p'));
              if (v >= 1 && v <= doc.pageCount) scrollToPage(v);
            }}
          >
            <span>{t('Page')}</span>
            <input key={page} name="p" className="input" defaultValue={page} inputMode="numeric" aria-label={t('Aller à la page')} />
            <span>{t('sur {n}', { n: doc.pageCount })}</span>
          </form>
        )}
        <div className="group">
        <button className="btn icon ghost" aria-label={t('Dézoomer')} onClick={() => setScale((s) => Math.max(0.5, +(s - 0.15).toFixed(2)))}>
          <Icon name="zoomOut" />
        </button>
        <button className="btn icon ghost" aria-label={t('Zoomer')} onClick={() => setScale((s) => Math.min(3, +(s + 0.15).toFixed(2)))}>
          <Icon name="zoomIn" />
        </button>
        </div>
        <button className={`btn icon ${side ? 'soft' : 'ghost'}`} aria-label={t('Surlignages et notes')} onClick={() => setSide((v) => !v)}>
          <Icon name="note" />
        </button>
        <button className="btn" onClick={() => go(`/summary/${docId}`)} disabled={doc.kind === 'image'}>
          <Icon name="book" /> {t('Résumer')}
        </button>
        <button className="btn primary" onClick={() => setGen(true)} disabled={doc.kind === 'image'}>
          <Icon name="sparkle" /> {t('Générer')}
        </button>
      </div>

      <div className="reader-main">
        <div className="reader-scroll" ref={scrollRef}>
          {doc.kind === 'pdf' && pdf && base && width > 0 && (
            <PdfPages pdf={pdf} scale={scale} width={width} baseSize={base} highlights={highlights} onVisible={onVisible} onHighlightClick={(h) => (setActive(h), setSide(true))} />
          )}
          {doc.kind === 'pdf' && !pdf && <div className="empty">{t('Ouverture…')}</div>}
          {(doc.kind === 'text' || doc.kind === 'docx') && (
            <div className="text-doc" style={{ fontSize: 18 * scale }}>
              {textPages.map((tp) => (
                <section key={tp.page} data-page={tp.page}>
                  {tp.paras.map((para, i) => (
                    <p key={i} data-para={i} data-pg={tp.page}>
                      {markSegments(
                        para,
                        highlights.filter((h) => h.page === tp.page && h.para === i),
                      ).map((s, k) =>
                        s.hl ? (
                          <mark key={k} className={`hl-${s.hl.color}`} title={s.hl.note || undefined} onClick={() => (setActive(s.hl ?? null), setSide(true))}>
                            {s.text}
                          </mark>
                        ) : (
                          <span key={k}>{s.text}</span>
                        ),
                      )}
                    </p>
                  ))}
                </section>
              ))}
              {doc.kind === 'docx' && <p className="muted small">{t('Affichage du texte du document Word (mise en forme simplifiée).')}</p>}
            </div>
          )}
          {doc.kind === 'image' && blob && <ImageDoc blob={blob} scale={scale} />}
        </div>

        {side && (
          <aside className="side" aria-label={t('Surlignages et notes')}>
            <div className="row" style={{ marginBottom: 12 }}>
              <b style={{ fontSize: 17 }}>{t('Mes annotations')}</b>
              <span className="tag" style={{ margin: 0 }}>{highlights.length}</span>
              <span className="spacer" />
              <button className="btn icon ghost" aria-label={t('Fermer')} onClick={() => setSide(false)}>
                <Icon name="close" />
              </button>
            </div>
            {active && (
              <HighlightEditor
                key={active.id}
                h={highlights.find((x) => x.id === active.id) ?? active}
                onClose={() => setActive(null)}
                onCard={() => setCardFrom({ page: active.page, text: active.text, rects: [], x: 0, y: 0 })}
              />
            )}
            {!sortedHl.length && (
              <div className="empty" style={{ padding: '24px 8px' }}>
                <span className="kpi"><span className="ic c-sun"><Icon name="edit" /></span></span>
                <b style={{ fontSize: 16 }}>{t('Aucune annotation')}</b>
                <span className="small">{t("Sélectionne du texte pour le surligner, l'annoter ou en faire une flashcard.")}</span>
              </div>
            )}
            <div className="stack">
              {sortedHl.map((h) => (
                <div key={h.id} className={`hl-item ${h.color}`} onClick={() => (setActive(h), scrollToPage(h.page))}>
                  <div className="muted small">p. {h.page}</div>
                  <div style={{ fontSize: 14 }}>{h.text.length > 180 ? h.text.slice(0, 180) + '…' : h.text}</div>
                  {h.note && <div className="small" style={{ marginTop: 4 }}>📝 {h.note}</div>}
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>

      {pending && (
        <div className="selbar" style={{ left: Math.max(8, pending.x), top: pending.y }} onMouseDown={(e) => e.preventDefault()}>
          {COLORS.map((c) => (
            <button key={c} className={`swatch ${c}`} aria-label={t('Surligner en {c}', { c: t(COLOR_NAME[c]) })} onClick={() => saveHighlight(c)} />
          ))}
          <button className="btn icon" aria-label={t('Surligner et annoter')} onClick={() => saveHighlight('yellow', true)}>
            <Icon name="note" />
          </button>
          <button className="btn" onClick={() => (setCardFrom(pending), setPending(null))}>
            {t('+ Carte')}
          </button>
        </div>
      )}

      <PromptDialog
        open={!!cardFrom}
        title={t('Nouvelle flashcard')}
        label={t('Recto (question). Verso : « {text} »', { text: `${(cardFrom?.text ?? '').slice(0, 120)}${(cardFrom?.text.length ?? 0) > 120 ? '…' : ''}` })}
        confirm={t('Ajouter')}
        onClose={() => setCardFrom(null)}
        onSubmit={addCard}
      />
      <GenerateDialog docId={gen ? docId : null} initialFrom={1} initialTo={doc.pageCount} onClose={() => setGen(false)} />
    </div>
  );
}

function HighlightEditor({ h, onClose, onCard }: { h: Highlight; onClose: () => void; onCard: () => void }) {
  const [note, setNote] = useState(h.note);
  return (
    <div className="card stack" style={{ marginBottom: 12, padding: 12 }}>
      <div className="small muted">{t('Page {n}', { n: h.page })}</div>
      <div style={{ fontSize: 14 }}>{h.text}</div>
      <div className="row">
        {COLORS.map((c) => (
          <button key={c} className={`swatch ${c}`} style={{ outline: c === h.color ? '3px solid var(--text)' : undefined }} aria-label={t(COLOR_NAME[c])} onClick={() => db.highlights.update(h.id, { color: c })} />
        ))}
      </div>
      <textarea className="input" placeholder={t('Ta note…')} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => db.highlights.update(h.id, { note })} />
      <div className="row">
        <button className="btn" onClick={onCard}>{t('+ Carte')}</button>
        <button
          className="btn danger"
          onClick={async () => {
            await db.highlights.delete(h.id);
            onClose();
          }}
        >
          {t('Supprimer')}
        </button>
        <span className="spacer" />
        <button
          className="btn primary"
          onClick={async () => {
            await db.highlights.update(h.id, { note });
            onClose();
          }}
        >
          {t('OK')}
        </button>
      </div>
    </div>
  );
}

function ImageDoc({ blob, scale }: { blob: Blob; scale: number }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? <img className="img-doc" src={url} alt="" style={{ width: `${scale * 100}%`, maxWidth: 'none' }} data-page={1} /> : null;
}
