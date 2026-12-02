// Vignettes des documents (page 1 des PDF, images réduites), calculées une fois et stockées.
import { db, type Doc } from './db';
import { openPdf } from './pdf';

const W = 260;

async function pdfThumb(blob: Blob): Promise<string> {
  const pdf = await openPdf(await blob.arrayBuffer());
  try {
    const page = await pdf.getPage(1);
    const v1 = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: W / v1.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    await page.render({ canvas, viewport }).promise;
    return canvas.toDataURL('image/jpeg', 0.72);
  } finally {
    void pdf.loadingTask.destroy();
  }
}

async function imageThumb(blob: Blob): Promise<string> {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, W / bmp.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL('image/jpeg', 0.75);
}

const pending = new Set<string>();

/** Calcule la vignette d'un document si elle manque. Silencieux en cas d'échec. */
export async function ensureThumb(doc: Doc): Promise<void> {
  if (doc.thumb || pending.has(doc.id) || (doc.kind !== 'pdf' && doc.kind !== 'image')) return;
  pending.add(doc.id);
  try {
    const blob = (await db.blobs.get(doc.id))?.blob;
    if (!blob) return;
    const thumb = doc.kind === 'pdf' ? await pdfThumb(blob) : await imageThumb(blob);
    await db.docs.update(doc.id, { thumb });
  } catch {
    // vignette facultative : on garde l'icône
  } finally {
    pending.delete(doc.id);
  }
}

/** Vignettes manquantes, une à la fois pour ne pas bloquer l'interface. */
export async function ensureThumbs(docs: Doc[]): Promise<void> {
  for (const d of docs) await ensureThumb(d);
}
