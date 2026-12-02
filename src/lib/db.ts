// Base locale IndexedDB (Dexie). Rien ne quitte la tablette, sauf le texte envoyé à Claude
// au moment d'une génération. Ne jamais modifier version(1) : ajouter version(n+1).
import Dexie, { type Table } from 'dexie';

export type DocKind = 'pdf' | 'docx' | 'text' | 'image';

export interface Folder {
  id: string;
  parentId: string | null;
  name: string;
  createdAt: number;
}

export interface Doc {
  id: string;
  folderId: string | null;
  name: string;
  kind: DocKind;
  mime: string;
  size: number;
  pageCount: number;
  tags: string[];
  createdAt: number;
  lastOpenedAt?: number;
  lastPage?: number;
  thumb?: string; // vignette de la page 1 (data URL JPEG), non indexée
}

export interface DocBlob {
  id: string; // = Doc.id
  blob: Blob;
}

/** Texte d'une page (PDF) ou d'un bloc de paragraphes (autres formats). Sert à la recherche et à l'IA. */
export interface PageText {
  docId: string;
  page: number; // 1-indexé
  text: string;
}

export interface Rect {
  x: number; // fractions de la page, 0..1
  y: number;
  w: number;
  h: number;
}

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

export interface Highlight {
  id: string;
  docId: string;
  page: number;
  color: HighlightColor;
  text: string;
  note: string;
  rects: Rect[]; // PDF uniquement
  para?: number; // documents texte : index du paragraphe
  createdAt: number;
}

export type DeckKind = 'flash' | 'qcm';

export interface Deck {
  id: string;
  name: string;
  kind: DeckKind;
  folderId: string | null;
  docId: string | null;
  tags: string[];
  createdAt: number;
}

export interface Srs {
  due: number; // timestamp
  interval: number; // jours
  ease: number;
  reps: number;
  lapses: number;
}

export interface Card extends Srs {
  id: string;
  deckId: string;
  // Flashcard
  front: string;
  back: string;
  // QCM
  options: string[];
  correct: number[]; // index des bonnes réponses
  explanation: string;
  sourcePage: number | null;
  createdAt: number;
}

export interface Review {
  id?: number;
  cardId: string;
  deckId: string;
  ts: number;
  grade: number; // 0 à revoir, 1 difficile, 2 bien, 3 facile
  correct: boolean;
}

export interface Exam {
  id?: number;
  deckId: string;
  ts: number;
  score: number;
  total: number;
  durationMs: number;
}

export type SummaryKind = 'court' | 'fiche';
export type Lang = 'fr' | 'en';

export interface Summary {
  id: string;
  docId: string;
  kind: SummaryKind;
  lang: Lang;
  title: string;
  markdown: string;
  model: string;
  createdAt: number;
}

export interface Setting {
  key: string;
  value: unknown;
}

class RevisioDB extends Dexie {
  folders!: Table<Folder, string>;
  docs!: Table<Doc, string>;
  blobs!: Table<DocBlob, string>;
  pages!: Table<PageText, [string, number]>;
  highlights!: Table<Highlight, string>;
  decks!: Table<Deck, string>;
  cards!: Table<Card, string>;
  reviews!: Table<Review, number>;
  exams!: Table<Exam, number>;
  settings!: Table<Setting, string>;
  summaries!: Table<Summary, string>;

  constructor() {
    super('revisio');
    this.version(1).stores({
      folders: 'id, parentId, name',
      docs: 'id, folderId, name, kind, *tags, createdAt, lastOpenedAt',
      blobs: 'id',
      pages: '[docId+page], docId',
      highlights: 'id, docId, [docId+page], createdAt',
      decks: 'id, folderId, docId, kind, *tags, createdAt',
      cards: 'id, deckId, due, [deckId+due]',
      reviews: '++id, cardId, deckId, ts',
      exams: '++id, deckId, ts',
      settings: 'key',
    });
    // v2 : résumés de cours (aucune donnée existante à migrer).
    this.version(2).stores({
      summaries: 'id, docId, createdAt',
    });
  }
}

export const db = new RevisioDB();

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await db.settings.get(key);
  return s === undefined ? fallback : (s.value as T);
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}

/** Supprime un dossier, ses sous-dossiers, documents et paquets associés. */
export async function deleteFolderDeep(folderId: string): Promise<void> {
  const all = await db.folders.toArray();
  const ids = new Set<string>([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of all) {
      if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id);
        grew = true;
      }
    }
  }
  const docs = await db.docs.where('folderId').anyOf([...ids]).primaryKeys();
  for (const d of docs) await deleteDoc(d);
  const decks = await db.decks.where('folderId').anyOf([...ids]).primaryKeys();
  for (const d of decks) await deleteDeck(d);
  await db.folders.bulkDelete([...ids]);
}

export async function deleteDoc(docId: string): Promise<void> {
  await db.transaction('rw', [db.docs, db.blobs, db.pages, db.highlights, db.decks, db.summaries], async () => {
    await db.docs.delete(docId);
    await db.summaries.where('docId').equals(docId).delete();
    await db.blobs.delete(docId);
    await db.pages.where('docId').equals(docId).delete();
    await db.highlights.where('docId').equals(docId).delete();
    // Les paquets générés restent, simplement détachés du document.
    await db.decks.where('docId').equals(docId).modify({ docId: null });
  });
}

export async function deleteDeck(deckId: string): Promise<void> {
  await db.transaction('rw', [db.decks, db.cards, db.reviews, db.exams], async () => {
    await db.decks.delete(deckId);
    await db.cards.where('deckId').equals(deckId).delete();
    await db.reviews.where('deckId').equals(deckId).delete();
    await db.exams.where('deckId').equals(deckId).delete();
  });
}

/** Chemin d'un dossier, de la racine vers lui. */
export function folderPath(folders: Folder[], id: string | null): Folder[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const out: Folder[] = [];
  let cur = id ? byId.get(id) : undefined;
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    out.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return out;
}
