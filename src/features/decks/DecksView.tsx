// Tous les paquets, avec cartes à réviser aujourd'hui.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, folderPath } from '../../lib/db';
import { importDeckFile } from '../../lib/transfer';
import { EmptyArt, Icon, go, pickFiles, plural, toast } from '../../ui/kit';
import { DeckCard } from '../library/Cards';
import { t } from '../../i18n';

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
          <h1>{t('Mes révisions')}</h1>
          <div className="muted">{totalDue ? t('{n} aujourd’hui', { n: plural(totalDue, 'carte à revoir', 'cartes à revoir') }) : t('Rien à revoir pour le moment.')}</div>
        </div>
        <button
          className="btn"
          onClick={async () => {
            const [f] = await pickFiles('.json,.csv,.tsv,.txt', false);
            if (!f) return;
            try {
              const d = await importDeckFile(f, null);
              toast(t('Paquet « {name} » importé.', { name: d.name }), 'ok');
              go(`/deck/${d.id}`);
            } catch (e) {
              toast(e instanceof Error ? e.message : String(e), 'error', 7000);
            }
          }}
        >
          <Icon name="upload" /> {t('Importer un paquet')}
        </button>
        <button className="btn primary" disabled={!totalDue} onClick={() => go('/study/all')}>
          <Icon name="play" /> {t('Réviser tout')} ({totalDue})
        </button>
      </div>

      {data && !data.length && (
        <div className="empty">
          <EmptyArt kind="cards" />
          <b>{t("Aucun QCM ni paquet pour l'instant")}</b>
          <span>{t('Ouvre un cours dans le classeur et touche « Générer » : Claude prépare tes questions en une minute.')}</span>
          <button className="btn primary" style={{ marginTop: 10 }} onClick={() => go('/library')}>
            <Icon name="folder" /> {t('Aller au classeur')}
          </button>
        </div>
      )}

      {!!data?.length && (
        <>
          {data.some((r) => r.due) && <h2>{t("À revoir aujourd'hui")} <span className="count">{data.filter((r) => r.due).length}</span></h2>}
          <div className="grid">
            {data.filter((r) => r.due).map((r) => (
              <DeckCard key={r.deck.id} deck={r.deck} total={r.total} due={r.due} path={r.path} />
            ))}
          </div>
          {data.some((r) => !r.due) && <h2>{t('À jour')} <span className="count">{data.filter((r) => !r.due).length}</span></h2>}
          <div className="grid">
            {data.filter((r) => !r.due).map((r) => (
              <DeckCard key={r.deck.id} deck={r.deck} total={r.total} due={0} path={r.path} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
