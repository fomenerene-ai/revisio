// Cartes réutilisées par l'accueil et le classeur : document (avec vignette), dossier, paquet.
import type { Deck, Doc, Folder } from '../../lib/db';
import { formatSize } from '../../lib/text';
import { Icon, colorFor, go, plural, relDate } from '../../ui/kit';
import { t, tk } from '../../i18n';

const KIND = {
  pdf: { label: 'PDF', color: '#f0546a', icon: 'pdf' },
  docx: { label: 'WORD', color: '#3d8bff', icon: 'file' },
  text: { label: tk('TEXTE'), color: '#1fb58a', icon: 'file' },
  image: { label: 'IMAGE', color: '#ff9a3d', icon: 'image' },
} as const;

type MenuHandler = (e: React.MouseEvent) => void;

export function DocCard({ doc, onMenu }: { doc: Doc; onMenu?: MenuHandler }) {
  const k = KIND[doc.kind];
  const read = doc.lastPage && doc.pageCount > 1 ? Math.min(1, doc.lastPage / doc.pageCount) : 0;
  return (
    <div className="tile doc-card" role="button" tabIndex={0} onClick={() => go(`/doc/${doc.id}`)} onKeyDown={(e) => e.key === 'Enter' && go(`/doc/${doc.id}`)} onContextMenu={onMenu}>
      <div className="thumb">
        {doc.thumb ? <img src={doc.thumb} alt="" loading="lazy" /> : <span style={{ color: k.color }}><Icon name={k.icon} /></span>}
        <span className="badge" style={{ background: k.color }}>{t(k.label)}</span>
      </div>
      {read > 0 && (
        <div className="progress-mini" title={t('Lu jusqu’à la page {n}', { n: doc.lastPage ?? 0 })}>
          <i style={{ width: `${read * 100}%` }} />
        </div>
      )}
      <div className="body">
        <div className="t">{doc.name}</div>
        <div className="m">
          {doc.kind === 'pdf' ? plural(doc.pageCount, 'page', 'pages') : formatSize(doc.size)} · {relDate(doc.createdAt)}
        </div>
        {!!doc.tags.length && <div>{doc.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
      </div>
      {onMenu && (
        <button className="btn icon ghost more" aria-label={t('Actions')} onClick={(e) => (e.stopPropagation(), onMenu(e))}>
          <Icon name="more" />
        </button>
      )}
    </div>
  );
}

export function FolderCard({ folder, count, onOpen, onMenu }: { folder: Folder; count: number; onOpen: () => void; onMenu?: MenuHandler }) {
  return (
    <div className="tile folder-tile" style={{ ['--c' as string]: colorFor(folder.id) }} role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()} onContextMenu={onMenu}>
      <div className="ic">
        <Icon name="folder" />
      </div>
      <div style={{ minWidth: 0, paddingRight: 34 }}>
        <div className="t">{folder.name}</div>
        <div className="m">{count ? plural(count, 'élément', 'éléments') : t('Vide')}</div>
      </div>
      {onMenu && (
        <button className="btn icon ghost more" aria-label={t('Actions')} onClick={(e) => (e.stopPropagation(), onMenu(e))}>
          <Icon name="more" />
        </button>
      )}
    </div>
  );
}

export function DeckCard({ deck, total, due, path, onMenu }: { deck: Deck; total?: number; due?: number; path?: string; onMenu?: MenuHandler }) {
  const c = deck.kind === 'qcm' ? '#6c4dff' : '#ff9a3d';
  return (
    <div className="tile deck-card" style={{ ['--c' as string]: c }} role="button" tabIndex={0} onClick={() => go(`/deck/${deck.id}`)} onKeyDown={(e) => e.key === 'Enter' && go(`/deck/${deck.id}`)} onContextMenu={onMenu}>
      <div className="top">
        <div className="ic">
          <Icon name={deck.kind === 'qcm' ? 'check' : 'cards'} />
        </div>
        <div style={{ minWidth: 0, flex: 1, paddingRight: onMenu ? 34 : 0 }}>
          <div className="t">{deck.name}</div>
          <div className="m">
            {deck.kind === 'qcm' ? t('QCM') : t('Flashcards')}
            {total !== undefined && ` · ${deck.kind === 'qcm' ? plural(total, 'question', 'questions') : plural(total, 'carte', 'cartes')}`}
          </div>
        </div>
      </div>
      <div className="foot">
        {due ? <span className="tag due" style={{ margin: 0 }}>{t('{n} à revoir', { n: due })}</span> : total ? <span className="tag done" style={{ margin: 0 }}>{t('À jour')}</span> : null}
        {deck.tags.slice(0, 2).map((t) => <span key={t} className="tag" style={{ margin: 0 }}>#{t}</span>)}
        <span className="spacer" />
        {path && <span className="tiny" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140 }}>{path}</span>}
      </div>
      {onMenu && (
        <button className="btn icon ghost more" aria-label={t('Actions')} onClick={(e) => (e.stopPropagation(), onMenu(e))}>
          <Icon name="more" />
        </button>
      )}
    </div>
  );
}
