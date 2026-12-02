// Petits composants partagés : icônes, toasts, dialogues, menu contextuel, routeur par hash.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

const P = {
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  pdf: 'M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h4',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9.5a1 1 0 1 0 0-.01',
  cards: 'M4 7h12v13H4zM8 4h12v13',
  check: 'M4 12l5 5L20 6',
  stats: 'M5 20V10M12 20V4M19 20v-7',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  back: 'M15 5l-7 7 7 7',
  more: 'M12 6h.01M12 12h.01M12 18h.01',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  zoomIn: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5M11 8v6M8 11h6',
  zoomOut: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5M8 11h6',
  note: 'M5 4h14v12l-4 4H5zM15 20v-4h4',
  close: 'M6 6l12 12M18 6L6 18',
  play: 'M7 4l13 8-13 8z',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6',
  home: 'M3 11l9-7 9 7v9H3z',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
} as const;

export type IconName = keyof typeof P;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

/* ---------- Routeur par hash : #/chemin?x=y ---------- */
function subscribeHash(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}
export function useRoute(): { path: string[]; query: URLSearchParams } {
  const hash = useSyncExternalStore(subscribeHash, () => location.hash);
  const raw = hash.replace(/^#\/?/, '');
  const [p = '', q = ''] = raw.split('?');
  return { path: p.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q) };
}
export function go(path: string): void {
  location.hash = path.startsWith('#') ? path : `#${path}`;
}

/* ---------- Toasts ---------- */
type Toast = { id: number; msg: string; kind: 'info' | 'error' | 'ok' };
let toasts: Toast[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export function toast(msg: string, kind: Toast['kind'] = 'info', ms = 4000): void {
  const id = Date.now() + Math.random();
  toasts = [...toasts, { id, msg, kind }].slice(-3);
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, ms);
}
export function Toasts() {
  const list = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => toasts,
  );
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}

/* ---------- Dialogue modal natif ---------- */
export function Dialog({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="dlg"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && <div className="dlg-body">{children}</div>}
    </dialog>
  );
}

/** Saisie d'un texte (renommer, créer un dossier…). */
export function PromptDialog(props: {
  open: boolean;
  title: string;
  label: string;
  initial?: string;
  confirm?: string;
  onClose: () => void;
  onSubmit: (value: string) => void;
}) {
  const [v, setV] = useState(props.initial ?? '');
  useEffect(() => setV(props.initial ?? ''), [props.initial, props.open]);
  return (
    <Dialog open={props.open} onClose={props.onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (v.trim()) props.onSubmit(v.trim());
        }}
      >
        <h3>{props.title}</h3>
        <label className="field">
          {props.label}
          <input className="input" autoFocus value={v} onChange={(e) => setV(e.target.value)} />
        </label>
        <div className="dlg-actions">
          <button type="button" className="btn" onClick={props.onClose}>
            Annuler
          </button>
          <button className="btn primary" disabled={!v.trim()}>
            {props.confirm ?? 'Valider'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  text: string;
  confirm: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={props.open} onClose={props.onClose}>
      <h3>{props.title}</h3>
      <p className="muted" style={{ margin: 0 }}>
        {props.text}
      </p>
      <div className="dlg-actions">
        <button className="btn" onClick={props.onClose}>
          Annuler
        </button>
        <button className="btn primary" onClick={props.onConfirm}>
          {props.confirm}
        </button>
      </div>
    </Dialog>
  );
}

/* ---------- Menu contextuel ---------- */
export interface MenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
}
export function useMenu() {
  const [state, setState] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  useEffect(() => {
    if (!state) return;
    const close = () => setState(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [state]);
  const open = (e: { clientX: number; clientY: number }, items: MenuItem[]) => {
    const x = Math.min(e.clientX, window.innerWidth - 220);
    const y = Math.min(e.clientY, window.innerHeight - items.length * 46 - 20);
    setState({ x, y, items });
  };
  const node = state ? (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 49 }} onClick={() => setState(null)} />
      <div className="menu" style={{ left: state.x, top: state.y }} role="menu">
        {state.items.map((it) => (
          <button
            key={it.label}
            role="menuitem"
            className={it.danger ? 'danger' : ''}
            onClick={() => {
              setState(null);
              it.onClick();
            }}
          >
            {it.label}
          </button>
        ))}
      </div>
    </>
  ) : null;
  return { open, node };
}

/** Sélecteur de fichiers déclenché par code. */
export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

export function relDate(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
