// Choix d'un dossier de destination dans l'arborescence.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, type Folder } from '../../lib/db';
import { Dialog } from '../../ui/kit';
import { t } from '../../i18n';

function descendants(all: Folder[], id: string): Set<string> {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of all) if (f.parentId && out.has(f.parentId) && !out.has(f.id)) (out.add(f.id), (grew = true));
  }
  return out;
}

export function FolderPicker(props: {
  open: boolean;
  title: string;
  exclude?: string; // dossier déplacé : ni lui ni ses descendants
  onClose: () => void;
  onPick: (folderId: string | null) => void;
}) {
  const folders = useLiveQuery(() => db.folders.toArray(), []) ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const banned = props.exclude ? descendants(folders, props.exclude) : new Set<string>();

  const render = (parent: string | null, depth: number): React.ReactNode =>
    folders
      .filter((f) => f.parentId === parent && !banned.has(f.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map((f) => (
        <div key={f.id}>
          <button
            className={`btn ghost`}
            style={{ paddingLeft: 12 + depth * 20, width: '100%', justifyContent: 'flex-start', background: sel === f.id ? 'var(--panel-2)' : undefined }}
            onClick={() => setSel(f.id)}
          >
            📁 {f.name}
          </button>
          {render(f.id, depth + 1)}
        </div>
      ));

  return (
    <Dialog open={props.open} onClose={props.onClose}>
      <h3>{props.title}</h3>
      <div style={{ maxHeight: '50vh', overflow: 'auto', border: '1px solid var(--line)', borderRadius: 10, padding: 4 }}>
        <button
          className="btn ghost"
          style={{ width: '100%', justifyContent: 'flex-start', background: sel === null ? 'var(--panel-2)' : undefined }}
          onClick={() => setSel(null)}
        >
          {t('🏠 Racine du classeur')}
        </button>
        {render(null, 1)}
      </div>
      <div className="dlg-actions">
        <button className="btn" onClick={props.onClose}>
          {t('Annuler')}
        </button>
        <button className="btn primary" onClick={() => props.onPick(sel)}>
          {t('Déplacer ici')}
        </button>
      </div>
    </Dialog>
  );
}
