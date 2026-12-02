// Tous les paquets, avec cartes à réviser aujourd'hui.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, folderPath } from '../../lib/db';
import { importDeckFile } from '../../lib/transfer';
import { Icon, go, pickFiles, plural, toast } from '../../ui/kit';

export function DecksView() {
  const data = useLiveQuery(async () => {
    const now = Date.now();
    const decks = await db.decks.orderBy('createdAt').reverse().toArray();
    const folders = await db.folders.toArray();
    const rows = await Promise.all(
      decks.map(async (d) => ({
        deck: d,
        total: await db.cards.where('deckId').equals(d.id).count(),
        due: await db.cards.where('[deckId+due]').between([d.id, 0], [d.id, now], true, true).count(),
        path: folderPath(folders, d.folderId).map((f) => f.name).join(' › '),
      })),
    );
    return rows;
  }, []);
  const totalDue = data?.reduce((n, r) => n + r.due, 0) ?? 0;

  return (
    <div className="page">
      <div className="head">
        <div style={{ flex: 1 }}>
          <h1>Réviser</h1>
          <div className="muted">{totalDue ? `${plural(totalDue, 'carte à revoir', 'cartes à revoir')} aujourd'hui` : 'Rien à revoir pour le moment.'}</div>
        </div>
        <button
          className="btn"
          onClick={async () => {
            const [f] = await pickFiles('.json,.csv,.tsv,.txt', false);
            if (!f) return;
            try {
              const d = await importDeckFile(f, null);
              toast(`Paquet « ${d.name} » importé.`, 'ok');
              go(`/deck/${d.id}`);
            } catch (e) {
              toast(e instanceof Error ? e.message : String(e), 'error', 7000);
            }
          }}
        >
          <Icon name="upload" /> Importer un paquet
        </button>
        <button className="btn primary" disabled={!totalDue} onClick={() => go('/study/all')}>
          <Icon name="play" /> Tout réviser
        </button>
      </div>

      {data && !data.length && (
        <div className="empty">
          <p>Aucun QCM ni paquet de flashcards.</p>
          <p className="small">Ouvre un document du classeur et touche « Générer ».</p>
          <button className="btn primary" onClick={() => go('/library')}>Aller au classeur</button>
        </div>
      )}

      <div className="grid">
        {data?.map(({ deck, total, due, path }) => (
          <div key={deck.id} className="tile" role="button" tabIndex={0} onClick={() => go(`/deck/${deck.id}`)}>
            <div className="ic" style={{ color: 'var(--accent)' }}>
              <Icon name={deck.kind === 'qcm' ? 'check' : 'cards'} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="t">{deck.name}</div>
              <div className="m">
                {deck.kind === 'qcm' ? 'QCM' : 'Flashcards'} · {plural(total, 'élément', 'éléments')}
                {path ? ` · ${path}` : ''}
              </div>
              {due > 0 && <span className="tag on">{due} à revoir</span>}
              {deck.tags.map((t) => <span key={t} className="tag">#{t}</span>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
