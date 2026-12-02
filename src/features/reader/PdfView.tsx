// Rendu PDF : pages dessinées à la demande (canvas + couche texte sélectionnable + surlignages).
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { pdfjs } from '../../lib/pdf';
import type { Highlight } from '../../lib/db';

interface Props {
  pdf: PDFDocumentProxy;
  scale: number; // 1 = largeur du conteneur
  width: number; // largeur disponible en px
  baseSize: { w: number; h: number }; // taille de la page 1 à l'échelle 1
  highlights: Highlight[];
  onVisible: (page: number) => void;
  onHighlightClick: (h: Highlight) => void;
}

export function PdfPages(props: Props) {
  const pages = Array.from({ length: props.pdf.numPages }, (_, i) => i + 1);
  return (
    <>
      {pages.map((n) => (
        <PdfPage key={n} n={n} {...props} highlights={props.highlights.filter((h) => h.page === n)} />
      ))}
    </>
  );
}

function PdfPage({ n, pdf, scale, width, baseSize, highlights, onVisible, onHighlightClick }: Props & { n: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(n <= 2);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  const fit = (width / baseSize.w) * scale;
  const w = (size?.w ?? baseSize.w) * fit;
  const h = (size?.h ?? baseSize.h) * fit;

  // Rendu seulement quand la page approche de l'écran ; page courante signalée.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setNear(true);
        }
      },
      { rootMargin: '150% 0px' },
    );
    const cur = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) onVisible(n);
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    cur.observe(el);
    return () => {
      io.disconnect();
      cur.disconnect();
    };
  }, [n, onVisible]);

  useEffect(() => {
    if (!near || width <= 0) return;
    let cancelled = false;
    let page: PDFPageProxy | null = null;
    let task: { cancel: () => void } | null = null;
    let textLayer: { cancel: () => void } | null = null;
    (async () => {
      page = await pdf.getPage(n);
      if (cancelled) return;
      const v1 = page.getViewport({ scale: 1 });
      setSize({ w: v1.width, h: v1.height });
      const s = (width / baseSize.w) * scale;
      const viewport = page.getViewport({ scale: s });
      const canvas = canvasRef.current;
      const text = textRef.current;
      if (!canvas || !text) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      const rt = page.render({
        canvas,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });
      task = rt;
      await rt.promise.catch(() => undefined);
      if (cancelled) return;
      const { TextLayer } = await pdfjs();
      text.replaceChildren();
      const tl = new TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport });
      textLayer = tl;
      await tl.render().catch(() => undefined);
    })();
    return () => {
      cancelled = true;
      task?.cancel();
      textLayer?.cancel();
    };
  }, [near, pdf, n, scale, width, baseSize.w]);

  return (
    <div
      ref={ref}
      className="pdf-page"
      data-page={n}
      style={{ width: w, height: h, ['--total-scale-factor' as string]: fit, ['--scale-factor' as string]: fit, ['--user-unit' as string]: 1 }}
    >
      {near && <canvas ref={canvasRef} />}
      <div className="hl-layer">
        {highlights.flatMap((hl) =>
          hl.rects.map((r, i) => (
            <div
              key={`${hl.id}-${i}`}
              className={`hl-${hl.color}`}
              title={hl.note || undefined}
              style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }}
              onClick={() => onHighlightClick(hl)}
            />
          )),
        )}
      </div>
      <div ref={textRef} className="textLayer" />
      <span className="num">{n}</span>
    </div>
  );
}
