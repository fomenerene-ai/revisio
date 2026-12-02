// Petits composants partagés : icônes, toasts, dialogues, menu contextuel, routeur par hash.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { locale, t } from '../i18n';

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
  home: 'M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
  flame: 'M12 22c4 0 7-2.7 7-7 0-3.5-2.2-5.6-3.6-7.6-.4 1.8-1.4 3-2.6 3.6.2-3.2-1-6.3-3.8-8 .3 3.4-1.6 5.3-3 7.2C4.8 11.8 5 13.4 5 15c0 4.3 3 7 7 7z',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M19 19v2H6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  move: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM10 13h6M13 10l3 3-3 3',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  monitor: 'M3 4h18v12H3zM8 20h8M12 16v4',
  key: 'M15 7a4 4 0 1 1-3.7 5.5L4 20H2v-3l2-2h2v-2h2l1.3-1.3A4 4 0 0 1 15 7zM16.5 8.5h.01',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  xcircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15 9l-6 6M9 9l6 6',
  ok: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
} as const;

export type IconName = keyof typeof P;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

/* ---------- Couleurs de marque, attribuées de façon stable ---------- */
export const PALETTE = ['#6c4dff', '#ff9a3d', '#1fb58a', '#3d8bff', '#ff6fae', '#f0546a', '#d4a017', '#8b5cf6'];
export function colorFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length] ?? '#6c4dff';
}

/* ---------- Illustrations des écrans vides ---------- */
export function EmptyArt({ kind }: { kind: 'folder' | 'cards' | 'search' | 'done' }) {
  const body = {
    folder: (
      <>
        <rect x="30" y="38" width="120" height="82" rx="14" fill="#ffc23d" />
        <path d="M30 52a14 14 0 0 1 14-14h30l12 12h50a14 14 0 0 1 14 14v6H30z" fill="#ffd56b" />
        <rect x="58" y="22" width="56" height="70" rx="8" fill="#fff" stroke="#ebe3d8" strokeWidth="2" transform="rotate(-8 86 57)" />
        <rect x="74" y="18" width="56" height="70" rx="8" fill="#fff" stroke="#ebe3d8" strokeWidth="2" />
        <path d="M86 38h32M86 48h24M86 58h28" stroke="#6c4dff" strokeWidth="5" strokeLinecap="round" />
        <rect x="30" y="66" width="120" height="54" rx="14" fill="#ffc23d" />
      </>
    ),
    cards: (
      <>
        <rect x="36" y="34" width="78" height="96" rx="14" fill="#ff8fb8" transform="rotate(-14 75 82)" />
        <rect x="62" y="22" width="82" height="100" rx="14" fill="#6c4dff" />
        <path d="M86 70l12 12 24-26" fill="none" stroke="#ffc23d" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="150" cy="30" r="8" fill="#1fb58a" />
        <circle cx="30" cy="120" r="5" fill="#3d8bff" />
      </>
    ),
    search: (
      <>
        <circle cx="80" cy="66" r="40" fill="#efeaff" stroke="#6c4dff" strokeWidth="10" />
        <path d="M110 96l30 30" stroke="#6c4dff" strokeWidth="14" strokeLinecap="round" />
        <path d="M64 60h32M64 74h22" stroke="#ffc23d" strokeWidth="7" strokeLinecap="round" />
      </>
    ),
    done: (
      <>
        <circle cx="90" cy="72" r="52" fill="#dcf6ec" />
        <circle cx="90" cy="72" r="36" fill="#1fb58a" />
        <path d="M74 72l11 11 22-24" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M30 30l6 6M150 24l-5 8M156 110l-8-3M26 112l8-4" stroke="#ffc23d" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
  }[kind];
  return (
    <svg className="art" viewBox="0 0 180 145" aria-hidden="true">
      {body}
    </svg>
  );
}

/* ---------- Confettis (fin de session réussie) ---------- */
export function Confetti() {
  const [pieces] = useState(() =>
    Array.from({ length: 90 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      dur: 1.8 + Math.random() * 1.6,
      color: PALETTE[i % PALETTE.length],
      rot: Math.random() * 360,
    })),
  );
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, transform: `rotate(${p.rot}deg)` }} />
      ))}
    </div>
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
          <span className="dot" aria-hidden="true" />
          <span>{t.msg}</span>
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
            {t('Annuler')}
          </button>
          <button className="btn primary" disabled={!v.trim()}>
            {props.confirm ?? t('Valider')}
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
          {t('Annuler')}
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
  icon?: IconName;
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
            {it.icon && <Icon name={it.icon} />}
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

/** « 3 cartes » : les deux formes sont des clés françaises, traduites ici. */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${t(n > 1 ? many : one)}`;
}

export function relDate(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
}
