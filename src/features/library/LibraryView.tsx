// Classeur : dossiers imbriqués, documents, paquets, étiquettes, import par glisser-déposer.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db, deleteDeck, deleteDoc, deleteFolderDeep, folderPath, uid, type DeckKind } from '../../lib/db';
import { importFile } from '../../lib/importer';
import { parseTags } from '../../lib/text';
import { ensureThumb, ensureThumbs } from '../../lib/thumbs';
import { ConfirmDialog, EmptyArt, Icon, PromptDialog, go, pickFiles, plural, toast, useMenu, type MenuItem } from '../../ui/kit';
import { DeckCard, DocCard, FolderCard } from './Cards';
import { FolderPicker } from './FolderPicker';
import { GenerateDialog } from '../generate/GenerateDialog';
import { t } from '../../i18n';

export const ACCEPT = '.pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp,.gif,application/pdf,text/plain,image/*';

type Sort = 'name' | 'recent';

type Target = { type: 'folder' | 'doc' | 'deck'; id: string; name: string; tags?: string[] };

export async function importMany(files: File[], folderId: string | null): Promise<void> {
  let ok = 0;
  for (const f of files) {
    try {
      toast(t('Import de « {name} »…', { name: f.name }), 'info', 2500);
      const doc = await importFile(f, folderId);
      void ensureThumb(doc);
      ok++;
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error', 7000);
    }
  }
  if (ok) toast(`${plural(ok, 'fichier importé', 'fichiers importés')}.`, 'ok');
}

export function LibraryView({ folderId, tag }: { folderId: string | null; tag: string | null }) {
  const folders = useLiveQuery(() => db.folders.toArray(), []) ?? [];
  const docs = useLiveQuery(
    () => (tag ? db.docs.where('tags').equals(tag).toArray() : db.docs.filter((d) => d.folderId === folderId).toArray()),
    [folderId, tag],
  );
  const decks = useLiveQuery(
    () => (tag ? db.decks.where('tags').equals(tag).toArray() : db.decks.filter((d) => d.folderId === folderId).toArray()),
    [folderId, tag],
  );
  const allTags = useLiveQuery(async () => {
    const s = new Set<string>();
    await db.docs.each((d) => d.tags.forEach((x) => s.add(x)));
    await db.decks.each((d) => d.tags.forEach((x) => s.add(x)));
    return [...s].sort((a, b) => a.localeCompare(b, 'fr'));
  }, []);
  const counts = useLiveQuery(async () => {
    const m = new Map<string, number>();
    await db.docs.each((d) => d.folderId && m.set(d.folderId, (m.get(d.folderId) ?? 0) + 1));
    await db.folders.each((f) => f.parentId && m.set(f.parentId, (m.get(f.parentId) ?? 0) + 1));
    return m;
  }, []);

  const [q, setQ] = useState('');
  const [newFolder, setNewFolder] = useState(false);
  const [rename, setRename] = useState<Target | null>(null);
  const [tagsFor, setTagsFor] = useState<Target | null>(null);
  const [move, setMove] = useState<Target | null>(null);
  const [del, setDel] = useState<Target | null>(null);
  const [gen, setGen] = useState<{ docId: string; kind: DeckKind } | null>(null);
  const [drag, setDrag] = useState(false);
  const [sort, setSort] = useState<Sort>('recent');
  const menu = useMenu();

  const sub = useMemo(
    () => (tag ? [] : folders.filter((f) => f.parentId === folderId).sort((a, b) => a.name.localeCompare(b.name, 'fr'))),
    [folders, folderId, tag],
  );
  const crumbs = folderPath(folders, folderId);
  const current = crumbs[crumbs.length - 1];

  useEffect(() => {
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      depth++;
      setDrag(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDrag(false);
    };
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setDrag(false);
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length) void importMany(files, folderId);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [folderId]);

  useEffect(() => {
    if (docs?.length) void ensureThumbs(docs);
  }, [docs]);

  const openFolder = (id: string | null) => go(id ? `/library?folder=${id}` : '/library');

  const itemMenu = (e: React.MouseEvent, it: Target) => {
    e.stopPropagation();
    e.preventDefault();
    const items: MenuItem[] = [];
    if (it.type === 'doc') {
      items.push(
        { label: t('Générer un QCM'), icon: 'sparkle', onClick: () => setGen({ docId: it.id, kind: 'qcm' }) },
        { label: t('Générer des flashcards'), icon: 'cards', onClick: () => setGen({ docId: it.id, kind: 'flash' }) },
        { label: t('Résumer le cours'), icon: 'book', onClick: () => go(`/summary/${it.id}`) },
      );
    }
    items.push({ label: t('Renommer'), icon: 'edit', onClick: () => setRename(it) }, { label: t('Déplacer'), icon: 'move', onClick: () => setMove(it) });
    if (it.type !== 'folder') items.push({ label: t('Étiquettes'), icon: 'tag', onClick: () => setTagsFor(it) });
    menu.open(e, [...items, { label: t('Supprimer'), icon: 'trash', onClick: () => setDel(it), danger: true }]);
  };

  const doRename = async (name: string) => {
    if (!rename) return;
    const table = rename.type === 'folder' ? db.folders : rename.type === 'doc' ? db.docs : db.decks;
    await table.update(rename.id, { name });
    setRename(null);
  };
  const doMove = async (dest: string | null) => {
    if (!move) return;
    if (move.type === 'folder') await db.folders.update(move.id, { parentId: dest });
    else if (move.type === 'doc') await db.docs.update(move.id, { folderId: dest });
    else await db.decks.update(move.id, { folderId: dest });
    toast(t('Déplacé.'), 'ok');
    setMove(null);
  };
  const doDelete = async () => {
    if (!del) return;
    if (del.type === 'folder') await deleteFolderDeep(del.id);
    else if (del.type === 'doc') await deleteDoc(del.id);
    else await deleteDeck(del.id);
    toast(t('Supprimé.'), 'ok');
    setDel(null);
  };
  const doTags = async (v: string) => {
    if (!tagsFor) return;
    const tags = parseTags(v);
    if (tagsFor.type === 'doc') await db.docs.update(tagsFor.id, { tags });
    else await db.decks.update(tagsFor.id, { tags });
    setTagsFor(null);
  };

  const empty = !sub.length && !docs?.length && !decks?.length;
  const byName = <T extends { name: string; createdAt: number }>(a: T, b: T) =>
    sort === 'name' ? a.name.localeCompare(b.name, 'fr') : b.createdAt - a.createdAt;

  return (
    <div className="page">
      <div className="head">
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1>{tag ? `#${tag}` : current ? current.name : t('Mon classeur')}</h1>
          <nav className="crumbs" aria-label={t("Fil d'Ariane")}>
            <button onClick={() => openFolder(null)}>{t('Classeur')}</button>
            {crumbs.map((c) => (
              <span key={c.id}>
                › <button onClick={() => openFolder(c.id)}>{c.name}</button>
              </span>
            ))}
          </nav>
        </div>
        {!tag && (
          <button className="btn" onClick={() => setNewFolder(true)}>
            <Icon name="plus" /> {t('Nouveau dossier')}
          </button>
        )}
        <button className="btn primary" onClick={async () => importMany(await pickFiles(ACCEPT), tag ? null : folderId)}>
          <Icon name="upload" /> {t('Importer des fichiers')}
        </button>
      </div>

      <form
        className="search"
        style={{ marginBottom: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <Icon name="search" />
        <input className="input" type="search" placeholder={t('Rechercher dans tous tes cours, notes et cartes…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Rechercher')} />
      </form>

      <div className="row" style={{ marginBottom: 6, alignItems: 'flex-start' }}>
        <div className="chips" style={{ flex: 1, marginBottom: 0 }}>
          {allTags?.map((tg) => (
            <button key={tg} className={`chip ${tg === tag ? 'on' : ''}`} onClick={() => go(tg === tag ? '/library' : `/library?tag=${encodeURIComponent(tg)}`)}>
              #{tg}
            </button>
          ))}
        </div>
        {!empty && (
          <div className="seg" role="group" aria-label={t('Trier')}>
            <button className={sort === 'recent' ? 'on' : ''} onClick={() => setSort('recent')}>{t('Récents')}</button>
            <button className={sort === 'name' ? 'on' : ''} onClick={() => setSort('name')}>{t('A à Z')}</button>
          </div>
        )}
      </div>

      {empty && (
        <div className="empty">
          <EmptyArt kind="folder" />
          <b>{tag ? t('Rien avec cette étiquette') : current ? t('Ce dossier est vide') : t('Ton classeur est vide')}</b>
          <span>{t('Importe un PDF, un document Word, un texte ou une image. Tu peux aussi les glisser ici.')}</span>
          {!tag && (
            <button className="btn primary" style={{ marginTop: 10 }} onClick={async () => importMany(await pickFiles(ACCEPT), folderId)}>
              <Icon name="upload" /> {t('Importer des fichiers')}
            </button>
          )}
        </div>
      )}

      {!!sub.length && (
        <>
          <h2>{t('Dossiers')} <span className="count">{sub.length}</span></h2>
          <div className="grid">
            {sub.map((f) => (
              <FolderCard
                key={f.id}
                folder={f}
                count={counts?.get(f.id) ?? 0}
                onOpen={() => openFolder(f.id)}
                onMenu={(e) => itemMenu(e, { type: 'folder', id: f.id, name: f.name })}
              />
            ))}
          </div>
        </>
      )}
      {!!docs?.length && (
        <>
          <h2>{t('Documents')} <span className="count">{docs.length}</span></h2>
          <div className="grid">
            {docs.sort(byName).map((d) => (
              <DocCard key={d.id} doc={d} onMenu={(e) => itemMenu(e, { type: 'doc', id: d.id, name: d.name, tags: d.tags })} />
            ))}
          </div>
        </>
      )}
      {!!decks?.length && (
        <>
          <h2>{t('QCM et flashcards')} <span className="count">{decks.length}</span></h2>
          <div className="grid">
            {decks.sort(byName).map((d) => (
              <DeckCard key={d.id} deck={d} onMenu={(e) => itemMenu(e, { type: 'deck', id: d.id, name: d.name, tags: d.tags })} />
            ))}
          </div>
        </>
      )}

      {drag && <div className="drop">{t('Dépose tes fichiers pour les importer ici')}</div>}
      {menu.node}

      <PromptDialog
        open={newFolder}
        title={t('Nouveau dossier')}
        label={t('Nom')}
        confirm={t('Créer')}
        onClose={() => setNewFolder(false)}
        onSubmit={async (name) => {
          await db.folders.add({ id: uid(), parentId: folderId, name, createdAt: Date.now() });
          setNewFolder(false);
        }}
      />
      <PromptDialog open={!!rename} title={t('Renommer')} label={t('Nouveau nom')} initial={rename?.name} onClose={() => setRename(null)} onSubmit={doRename} />
      <PromptDialog
        open={!!tagsFor}
        title={t('Étiquettes')}
        label={t('Séparées par des virgules (ex. : anatomie, partiel, s1)')}
        initial={tagsFor?.tags?.join(', ')}
        onClose={() => setTagsFor(null)}
        onSubmit={doTags}
      />
      <FolderPicker open={!!move} title={t('Déplacer « {name} »', { name: move?.name ?? '' })} exclude={move?.type === 'folder' ? move.id : undefined} onClose={() => setMove(null)} onPick={doMove} />
      <ConfirmDialog
        open={!!del}
        title={t('Supprimer ?')}
        text={
          del?.type === 'folder'
            ? t('« {name} » et tout son contenu (sous-dossiers, documents, paquets) seront supprimés.', { name: del.name })
            : del?.type === 'doc'
              ? t('« {name} » et ses surlignages seront supprimés. Les QCM et flashcards générés sont conservés.', { name: del.name })
              : t('« {name} » et sa progression seront supprimés.', { name: del?.name ?? '' })
        }
        confirm={t('Supprimer')}
        onClose={() => setDel(null)}
        onConfirm={doDelete}
      />
      <GenerateDialog docId={gen?.docId ?? null} initialKind={gen?.kind} onClose={() => setGen(null)} />
    </div>
  );
}
