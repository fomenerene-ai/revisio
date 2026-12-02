// Outils texte : normalisation pour la recherche, extraits.

export function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export interface Snippet {
  before: string;
  match: string;
  after: string;
}

/** Toutes les occurrences (insensibles aux accents et à la casse) avec contexte. */
export function findAll(text: string, query: string, max = 5, ctx = 60): Snippet[] {
  const q = norm(query.trim());
  if (!q) return [];
  const n = norm(text);
  const out: Snippet[] = [];
  let i = n.indexOf(q);
  while (i !== -1 && out.length < max) {
    out.push({
      before: (i > ctx ? '…' : '') + text.slice(Math.max(0, i - ctx), i).replace(/\s+/g, ' '),
      match: text.slice(i, i + q.length),
      after: text.slice(i + q.length, i + q.length + ctx).replace(/\s+/g, ' ') + '…',
    });
    i = n.indexOf(q, i + q.length);
  }
  return out;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

export function parseTags(s: string): string[] {
  return [
    ...new Set(
      s
        .split(/[,;#]/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}
