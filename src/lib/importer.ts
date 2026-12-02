// Import d'un fichier : détection du format, extraction du texte par page, stockage.
import { db, uid, type Doc, type DocKind, type PageText } from './db';
import { openPdf, pageText } from './pdf';
import { t } from '../i18n';

const PARAS_PER_PAGE = 12; // découpage des documents texte en « pages » logiques

export function detectKind(file: File): DocKind | null {
  const n = file.name.toLowerCase();
  if (file.type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (n.endsWith('.docx')) return 'docx';
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(n)) return 'image';
  if (file.type.startsWith('text/') || /\.(txt|md|markdown|csv)$/.test(n)) return 'text';
  return null;
}

export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function paginate(paras: string[]): string[] {
  const pages: string[] = [];
  for (let i = 0; i < paras.length; i += PARAS_PER_PAGE) {
    pages.push(paras.slice(i, i + PARAS_PER_PAGE).join('\n\n'));
  }
  return pages.length ? pages : [''];
}

export async function docxText(buf: ArrayBuffer): Promise<string> {
  const mammoth = await import('mammoth');
  const res = await mammoth.extractRawText({ arrayBuffer: buf });
  return res.value;
}

export class ImportError extends Error {}

export async function importFile(
  file: File,
  folderId: string | null,
  onProgress?: (msg: string) => void,
): Promise<Doc> {
  const kind = detectKind(file);
  if (!kind) {
    throw new ImportError(
      t('« {name} » : format non pris en charge. Formats acceptés : PDF, DOCX, TXT, MD, images.', { name: file.name }),
    );
  }
  const buf = await file.arrayBuffer();
  const id = uid();
  let pages: string[] = [];

  if (kind === 'pdf') {
    let pdf;
    try {
      pdf = await openPdf(buf);
    } catch {
      throw new ImportError(t('« {name} » : PDF illisible ou protégé par mot de passe.', { name: file.name }));
    }
    for (let i = 1; i <= pdf.numPages; i++) {
      if (i % 10 === 1) onProgress?.(t('Lecture page {n}/{total}', { n: i, total: pdf.numPages }));
      pages.push(await pageText(pdf, i));
    }
    await pdf.loadingTask.destroy();
  } else if (kind === 'docx') {
    try {
      pages = paginate(splitParagraphs(await docxText(buf)));
    } catch {
      throw new ImportError(t('« {name} » : fichier Word illisible.', { name: file.name }));
    }
  } else if (kind === 'text') {
    pages = paginate(splitParagraphs(new TextDecoder().decode(buf)));
  } else {
    pages = [''];
  }

  const doc: Doc = {
    id,
    folderId,
    name: file.name.replace(/\.[^.]+$/, ''),
    kind,
    mime: file.type || (kind === 'pdf' ? 'application/pdf' : 'application/octet-stream'),
    size: file.size,
    pageCount: pages.length,
    tags: [],
    createdAt: Date.now(),
  };
  const rows: PageText[] = pages.map((text, i) => ({ docId: id, page: i + 1, text }));
  await db.transaction('rw', [db.docs, db.blobs, db.pages], async () => {
    await db.docs.add(doc);
    await db.blobs.add({ id, blob: new Blob([buf], { type: doc.mime }) });
    await db.pages.bulkAdd(rows);
  });
  return doc;
}

/** Part du texte réellement extrait : sert à détecter les PDF scannés. */
export function textDensity(pages: PageText[]): number {
  if (!pages.length) return 0;
  const chars = pages.reduce((n, p) => n + p.text.replace(/\s/g, '').length, 0);
  return chars / pages.length;
}
