// Sauvegarde complète, partage de paquets, export Anki (TSV) et import CSV.
import { db, uid, type Card, type Deck } from './db';
import { newSrs } from './srs';
import { t } from '../i18n';

const FORMAT = 'revisio-backup';
const DECK_FORMAT = 'revisio-deck';

export function download(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

const today = () => new Date().toISOString().slice(0, 10);

export function safeName(s: string): string {
  return s.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'revisio';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Sauvegarde complète. Avec withFiles, les fichiers sont inclus (fichier plus lourd). */
export async function exportBackup(withFiles: boolean): Promise<void> {
  const parts: BlobPart[] = [];
  const tables = {
    folders: await db.folders.toArray(),
    docs: await db.docs.toArray(),
    pages: await db.pages.toArray(),
    highlights: await db.highlights.toArray(),
    decks: await db.decks.toArray(),
    cards: await db.cards.toArray(),
    reviews: await db.reviews.toArray(),
    exams: await db.exams.toArray(),
    settings: (await db.settings.toArray()).filter((s) => s.key !== 'apiKey'),
    summaries: await db.summaries.toArray(),
  };
  parts.push(`{"format":"${FORMAT}","version":1,"date":"${today()}","tables":${JSON.stringify(tables)},"blobs":[`);
  if (withFiles) {
    let first = true;
    for (const d of tables.docs) {
      const b = await db.blobs.get(d.id);
      if (!b) continue;
      parts.push(`${first ? '' : ','}{"id":${JSON.stringify(d.id)},"type":${JSON.stringify(b.blob.type)},"data":"`);
      parts.push(await blobToBase64(b.blob));
      parts.push('"}');
      first = false;
    }
  }
  parts.push(']}');
  download(new Blob(parts, { type: 'application/json' }), `revisio-sauvegarde-${today()}.json`);
}

interface Backup {
  format: string;
  tables: {
    folders: unknown[];
    docs: unknown[];
    pages: unknown[];
    highlights: unknown[];
    decks: unknown[];
    cards: unknown[];
    reviews: unknown[];
    exams: unknown[];
    settings: unknown[];
    summaries?: unknown[]; // absent des sauvegardes antérieures à la 0.3.0
  };
  blobs: { id: string; type: string; data: string }[];
}

/** Remplace toutes les données (sauf la clé API) par celles de la sauvegarde. */
export async function importBackup(file: File): Promise<string> {
  let data: Backup;
  try {
    data = JSON.parse(await file.text()) as Backup;
  } catch {
    throw new Error(t('Fichier illisible : ce n’est pas une sauvegarde Revisio.'));
  }
  if (data.format !== FORMAT) throw new Error(t('Ce fichier n’est pas une sauvegarde Revisio.'));
  const tb = data.tables;
  const apiKey = await db.settings.get('apiKey');
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((tb) => tb.clear()));
    await db.folders.bulkAdd(tb.folders as never[]);
    await db.docs.bulkAdd(tb.docs as never[]);
    await db.pages.bulkAdd(tb.pages as never[]);
    await db.highlights.bulkAdd(tb.highlights as never[]);
    await db.decks.bulkAdd(tb.decks as never[]);
    await db.cards.bulkAdd(tb.cards as never[]);
    await db.reviews.bulkAdd(tb.reviews as never[]);
    await db.exams.bulkAdd(tb.exams as never[]);
    await db.settings.bulkAdd(tb.settings as never[]);
    await db.summaries.bulkAdd((tb.summaries ?? []) as never[]);
    if (apiKey) await db.settings.put(apiKey);
    for (const b of data.blobs) await db.blobs.add({ id: b.id, blob: base64ToBlob(b.data, b.type) });
  });
  const missing = tb.docs.length - data.blobs.length;
  return missing > 0
    ? t('Sauvegarde restaurée. {n} fichier(s) non inclus : le texte reste consultable, pas l’original.', { n: missing })
    : t('Sauvegarde restaurée.');
}

/** Paquet seul, pour le partager ou le réimporter ailleurs (progression remise à zéro). */
export async function exportDeckJson(deckId: string): Promise<void> {
  const deck = await db.decks.get(deckId);
  if (!deck) return;
  const cards = await db.cards.where('deckId').equals(deckId).toArray();
  const payload = {
    format: DECK_FORMAT,
    version: 1,
    deck: { name: deck.name, kind: deck.kind, tags: deck.tags },
    cards: cards.map((c) => ({
      front: c.front,
      back: c.back,
      options: c.options,
      correct: c.correct,
      explanation: c.explanation,
      sourcePage: c.sourcePage,
    })),
  };
  download(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `${safeName(deck.name)}.revisio.json`,
  );
}

const tsvCell = (s: string) => s.replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');

/** Export Anki : fichier texte tabulé recto/verso, importable via Fichier › Importer. */
export async function exportDeckAnki(deckId: string): Promise<void> {
  const deck = await db.decks.get(deckId);
  if (!deck) return;
  const cards = await db.cards.where('deckId').equals(deckId).sortBy('createdAt');
  const lines = ['#separator:tab', '#html:true', `#deck:${deck.name}`, `#tags:${deck.tags.join(' ')}`];
  for (const c of cards) {
    if (deck.kind === 'qcm') {
      const opts = c.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('<br>');
      const ans = c.correct.map((i) => `${String.fromCharCode(65 + i)}. ${c.options[i] ?? ''}`).join('<br>');
      lines.push(`${tsvCell(c.front)}<br><br>${tsvCell(opts)}\t<b>${tsvCell(ans)}</b><br><br>${tsvCell(c.explanation)}`);
    } else {
      lines.push(`${tsvCell(c.front)}\t${tsvCell(c.back)}`);
    }
  }
  download(new Blob([lines.join('\n')], { type: 'text/plain' }), `${safeName(deck.name)}-anki.txt`);
}

/** Découpe une ligne CSV simple (guillemets gérés) selon le séparateur détecté. */
export function parseDelimited(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  const first = lines[0] ?? '';
  const sep = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
  return lines.map((line) => {
    const out: string[] = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (q && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = !q;
      } else if (ch === sep && !q) {
        out.push(cur);
        cur = '';
      } else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.replace(/<br\s*\/?>/gi, '\n').trim());
  });
}

/**
 * Import d'un paquet : .revisio.json, ou CSV/TSV (recto;verso).
 * CSV QCM : question;option A;option B;…;bonnes réponses (ex. « A » ou « A,C »).
 */
export async function importDeckFile(file: File, folderId: string | null): Promise<Deck> {
  const text = await file.text();
  const now = Date.now();
  const deckId = uid();
  const mk = (i: number, c: Partial<Card>): Card => ({
    ...newSrs(now),
    id: uid(),
    deckId,
    front: '',
    back: '',
    options: [],
    correct: [],
    explanation: '',
    sourcePage: null,
    createdAt: now + i,
    ...c,
  });
  let deck: Deck;
  let cards: Card[];
  if (file.name.endsWith('.json')) {
    const data = JSON.parse(text) as {
      format?: string;
      deck: { name: string; kind: Deck['kind']; tags: string[] };
      cards: Partial<Card>[];
    };
    if (data.format !== DECK_FORMAT) throw new Error(t('Ce fichier JSON n’est pas un paquet Revisio.'));
    deck = { id: deckId, name: data.deck.name, kind: data.deck.kind, tags: data.deck.tags ?? [], folderId, docId: null, createdAt: now };
    cards = data.cards.map((c, i) => mk(i, c));
  } else {
    const rows = parseDelimited(text).filter((r) => r.length >= 2);
    const isQcm = rows.every((r) => r.length >= 4 && /^[A-H](\s*[,+ ]\s*[A-H])*$/i.test(r[r.length - 1] ?? ''));
    const name = file.name.replace(/\.[^.]+$/, '');
    deck = { id: deckId, name, kind: isQcm ? 'qcm' : 'flash', tags: [], folderId, docId: null, createdAt: now };
    cards = rows.map((r, i) => {
      if (!isQcm) return mk(i, { front: r[0] ?? '', back: r[1] ?? '' });
      const options = r.slice(1, -1);
      const correct = (r[r.length - 1] ?? '')
        .toUpperCase()
        .split(/[,+ ]+/)
        .map((l) => l.charCodeAt(0) - 65)
        .filter((k) => k >= 0 && k < options.length);
      return mk(i, {
        front: r[0] ?? '',
        options,
        correct,
        back: correct.map((k) => options[k]).join(' ; '),
      });
    });
  }
  if (!cards.length) throw new Error(t('Aucune carte trouvée dans ce fichier.'));
  await db.transaction('rw', [db.decks, db.cards], async () => {
    await db.decks.add(deck);
    await db.cards.bulkAdd(cards);
  });
  return deck;
}
