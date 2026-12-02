// Recherche plein texte dans tous les documents, surlignages, notes et cartes.
import { useEffect, useState } from 'react';
import { db } from '../../lib/db';
import { findAll, norm, type Snippet } from '../../lib/text';
import { EmptyArt, Icon, go } from '../../ui/kit';
import { t } from '../../i18n';

interface Hit {
  docId: string;
  name: string;
  page: number;
  snippets: Snippet[];
}
interface CardHit {
  deckId: string;
  deck: string;
  front: string;
}

export function SearchView({ q }: { q: string }) {
  const [value, setValue] = useState(q);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [cards, setCards] = useState<CardHit[]>([]);

  useEffect(() => {
    setValue(q);
    if (!q.trim()) return setHits([]);
    let alive = true;
    setHits(null);
    void (async () => {
      const nq = norm(q);
      const docs = new Map((await db.docs.toArray()).map((d) => [d.id, d]));
      const out: Hit[] = [];
      await db.pages.each((p) => {
        if (out.length >= 200) return;
        if (!norm(p.text).includes(nq) && !norm(docs.get(p.docId)?.name ?? '').includes(nq)) return;
        const snippets = findAll(p.text, q, 3);
        if (snippets.length || p.page === 1) out.push({ docId: p.docId, name: docs.get(p.docId)?.name ?? '?', page: p.page, snippets });
      });
      const notes = await db.highlights.filter((h) => norm(h.note).includes(nq)).toArray();
      for (const h of notes) out.push({ docId: h.docId, name: docs.get(h.docId)?.name ?? '?', page: h.page, snippets: [{ before: '📝 ', match: h.note, after: '' }] });
      const decks = new Map((await db.decks.toArray()).map((d) => [d.id, d.name]));
      const ch = await db.cards.filter((c) => norm(c.front + ' ' + c.back).includes(nq)).limit(50).toArray();
      if (!alive) return;
      out.sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.page - b.page);
      setHits(out);
      setCards(ch.map((c) => ({ deckId: c.deckId, deck: decks.get(c.deckId) ?? '?', front: c.front })));
    })();
    return () => {
      alive = false;
    };
  }, [q]);

  return (
    <div className="page">
      <form
        className="row"
        style={{ marginBottom: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          go(`/search?q=${encodeURIComponent(value.trim())}`);
        }}
      >
        <button type="button" className="btn icon ghost" aria-label={t('Retour')} onClick={() => go('/library')}>
          <Icon name="back" />
        </button>
        <input className="input" style={{ flex: 1, minHeight: 52, borderRadius: 16 }} type="search" autoFocus placeholder={t('Rechercher…')} value={value} onChange={(e) => setValue(e.target.value)} />
        <button className="btn primary">{t('Chercher')}</button>
      </form>
      {hits === null && <p className="muted">{t('Recherche…')}</p>}
      {hits && !hits.length && !cards.length && q && (
        <div className="empty">
          <EmptyArt kind="search" />
          <b>{t('Aucun résultat pour « {q} »', { q })}</b>
          <span>{t("Vérifie l'orthographe ou essaie un mot plus court. Les accents et majuscules sont ignorés.")}</span>
        </div>
      )}
      {hits && hits.length > 0 && (
        <>
          <h2>Documents ({hits.length})</h2>
          <div className="stack">
            {hits.map((h, i) => (
              <a key={i} className="card" style={{ textDecoration: 'none', color: 'inherit' }} href={`#/doc/${h.docId}?page=${h.page}`}>
                <div>
                  <b>{h.name}</b> <span className="muted small">p. {h.page}</span>
                </div>
                {h.snippets.map((s, k) => (
                  <div key={k} className="small muted" style={{ marginTop: 4 }}>
                    {s.before}
                    <mark className="hl-yellow" style={{ color: 'inherit' }}>{s.match}</mark>
                    {s.after}
                  </div>
                ))}
              </a>
            ))}
          </div>
        </>
      )}
      {cards.length > 0 && (
        <>
          <h2>Cartes et questions ({cards.length})</h2>
          <div className="stack">
            {cards.map((c, i) => (
              <a key={i} className="card" style={{ textDecoration: 'none', color: 'inherit' }} href={`#/deck/${c.deckId}`}>
                <div>{c.front}</div>
                <div className="muted small">{c.deck}</div>
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
