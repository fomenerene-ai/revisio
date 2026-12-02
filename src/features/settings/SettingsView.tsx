// Réglages : clé API Claude, modèle, thème, sauvegarde, stockage.
import { useEffect, useState } from 'react';
import { db, getSetting, setSetting } from '../../lib/db';
import { DEFAULT_MODEL, MODELS, testKey } from '../../lib/ai';
import { exportBackup, importBackup } from '../../lib/transfer';
import { formatSize } from '../../lib/text';
import { ConfirmDialog, Icon, pickFiles, toast, type IconName } from '../../ui/kit';
import { applyTheme, type Theme } from '../../theme';

export function SettingsView() {
  const [key, setKey] = useState('');
  const [saved, setSaved] = useState('');
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [theme, setTheme] = useState<Theme>('auto');
  const [busy, setBusy] = useState(false);
  const [storage, setStorage] = useState<{ used: number; quota: number; persisted: boolean } | null>(null);
  const [wipe, setWipe] = useState(false);

  useEffect(() => {
    void (async () => {
      const k = await getSetting('apiKey', '');
      setKey(k);
      setSaved(k);
      setModel(await getSetting('model', DEFAULT_MODEL));
      setTheme(await getSetting<Theme>('theme', 'auto'));
      if (navigator.storage?.estimate) {
        const e = await navigator.storage.estimate();
        const persisted = (await navigator.storage.persisted?.()) ?? false;
        setStorage({ used: e.usage ?? 0, quota: e.quota ?? 0, persisted });
      }
    })();
  }, []);

  const mask = (k: string) => (k.length > 14 ? `${k.slice(0, 10)}…${k.slice(-4)}` : k);

  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <h1>Réglages</h1>
      <p className="muted" style={{ marginTop: 0 }}>Revisio fonctionne sans compte : tout reste sur ta tablette.</p>

      <h2><span className="kpi"><span className="ic c-violet" style={{ width: 36, height: 36, borderRadius: 10 }}><Icon name="key" /></span></span>Claude (génération)</h2>
      <div className="card stack">
        <p className="small muted" style={{ margin: 0 }}>
          Crée une clé sur console.anthropic.com (rubrique API Keys) et colle-la ici. Elle reste sur cette tablette et n'est jamais
          incluse dans les sauvegardes. Seul le texte des pages choisies est envoyé à Claude, au moment d'une génération. Chaque
          génération est facturée sur ton compte Anthropic.
        </p>
        <label className="field">
          Clé API {saved && <span>(actuelle : {mask(saved)})</span>}
          <input className="input" type="password" autoComplete="off" placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value.trim())} />
        </label>
        <label className="field">
          Modèle
          <select className="input" value={model} onChange={async (e) => (setModel(e.target.value), await setSetting('model', e.target.value))}>
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
        </label>
        <div className="row">
          <button
            className="btn primary"
            disabled={key === saved}
            onClick={async () => {
              await setSetting('apiKey', key);
              setSaved(key);
              toast(key ? 'Clé enregistrée.' : 'Clé effacée.', 'ok');
            }}
          >
            Enregistrer
          </button>
          <button
            className="btn"
            disabled={!saved || busy}
            onClick={async () => {
              setBusy(true);
              try {
                toast(await testKey(), 'ok');
              } catch (e) {
                toast(e instanceof Error ? e.message : String(e), 'error', 7000);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Test…' : 'Tester la clé'}
          </button>
        </div>
      </div>

      <h2><span className="kpi"><span className="ic c-sun" style={{ width: 36, height: 36, borderRadius: 10 }}><Icon name="sun" /></span></span>Affichage</h2>
      <div className="card">
        <div className="seg" role="radiogroup" aria-label="Thème">
          {([['auto', 'Automatique', 'monitor'], ['light', 'Clair', 'sun'], ['dark', 'Sombre', 'moon']] as [Theme, string, IconName][]).map(([t, label, icon]) => (
            <button key={t} role="radio" aria-checked={theme === t} className={theme === t ? 'on' : ''} onClick={async () => (setTheme(t), applyTheme(t), await setSetting('theme', t))}>
              <Icon name={icon} /> {label}
            </button>
          ))}
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>Automatique suit le réglage clair ou sombre de la tablette.</p>
      </div>

      <h2><span className="kpi"><span className="ic c-mint" style={{ width: 36, height: 36, borderRadius: 10 }}><Icon name="shield" /></span></span>Sauvegarde</h2>
      <div className="card stack">
        <p className="small muted" style={{ margin: 0 }}>
          Tout est stocké dans le navigateur de la tablette. Vider les données de Chrome pour ce site efface tout : exporte
          régulièrement et range le fichier dans Drive ou sur une clé.
        </p>
        <div className="row">
          <button className="btn primary" onClick={() => exportBackup(true)}>Exporter tout (avec fichiers)</button>
          <button className="btn" onClick={() => exportBackup(false)}>Exporter sans les fichiers</button>
          <button
            className="btn"
            onClick={async () => {
              const [f] = await pickFiles('.json,application/json', false);
              if (!f) return;
              try {
                toast(await importBackup(f), 'ok', 7000);
              } catch (e) {
                toast(e instanceof Error ? e.message : String(e), 'error', 7000);
              }
            }}
          >
            Restaurer une sauvegarde
          </button>
        </div>
        <p className="small muted" style={{ margin: 0 }}>La restauration remplace toutes les données actuelles (la clé API est conservée).</p>
      </div>

      <h2><span className="kpi"><span className="ic c-sky" style={{ width: 36, height: 36, borderRadius: 10 }}><Icon name="layers" /></span></span>Stockage</h2>
      <div className="card stack">
        {storage && (
          <div>
            {formatSize(storage.used)} utilisés sur {formatSize(storage.quota)} disponibles.{' '}
            {storage.persisted ? 'Stockage persistant accordé.' : 'Stockage non persistant : le navigateur peut le vider en cas de manque de place.'}
          </div>
        )}
        <div className="row">
          {storage && !storage.persisted && (
            <button
              className="btn"
              onClick={async () => {
                const ok = await navigator.storage.persist?.();
                setStorage({ ...storage, persisted: !!ok });
                toast(ok ? 'Stockage persistant accordé.' : 'Refusé par le navigateur. Installe l’app sur l’écran d’accueil puis réessaie.', ok ? 'ok' : 'error');
              }}
            >
              Demander le stockage persistant
            </button>
          )}
          <button className="btn danger" onClick={() => setWipe(true)}>Tout effacer</button>
        </div>
      </div>
      <p className="muted small" style={{ marginTop: 24 }}>Revisio {__APP_VERSION__} · 100 % local, sans compte.</p>

      <ConfirmDialog
        open={wipe}
        title="Tout effacer ?"
        text="Documents, dossiers, surlignages, paquets et progression seront supprimés définitivement. La clé API est conservée."
        confirm="Tout effacer"
        onClose={() => setWipe(false)}
        onConfirm={async () => {
          await db.transaction('rw', db.tables, async () => {
            for (const t of db.tables) if (t.name !== 'settings') await t.clear();
          });
          setWipe(false);
          toast('Données effacées.', 'ok');
        }}
      />
    </div>
  );
}
