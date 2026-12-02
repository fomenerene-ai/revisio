// Rendu Markdown minimal et sûr (aucun HTML injecté) pour les résumés :
// titres #, ##, ###, listes à puces ou numérotées (2 niveaux), paragraphes, **gras**, *italique*.
import type { ReactNode } from 'react';

export type Block =
  | { type: 'h'; level: 1 | 2 | 3; text: string }
  | { type: 'p'; text: string }
  | { type: 'list'; ordered: boolean; items: { text: string; sub: string[] }[] };

export function parseMarkdown(md: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ type: 'p', text: para.join(' ') });
    para = [];
  };
  for (const raw of md.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) {
      flush();
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      out.push({ type: 'h', level: (h[1]?.length ?? 1) as 1 | 2 | 3, text: h[2] ?? '' });
      continue;
    }
    const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      flush();
      const indent = (li[1] ?? '').replace(/\t/g, '  ').length;
      const ordered = /\d/.test(li[2] ?? '');
      const text = li[3] ?? '';
      const last = out[out.length - 1];
      if (indent >= 2 && last?.type === 'list' && last.items.length) {
        last.items[last.items.length - 1]?.sub.push(text);
      } else if (last?.type === 'list' && last.ordered === ordered) {
        last.items.push({ text, sub: [] });
      } else {
        out.push({ type: 'list', ordered, items: [{ text, sub: [] }] });
      }
      continue;
    }
    const last = out[out.length - 1];
    // ligne de continuation d'une puce
    if (!para.length && last?.type === 'list' && /^\s{2,}/.test(raw)) {
      const item = last.items[last.items.length - 1];
      if (item) item.text += ' ' + line.trim();
      continue;
    }
    para.push(line.trim());
  }
  flush();
  return out;
}

/** Gras et italique dans une ligne. */
export function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\*(?!\s)(.+?)\*|__(.+?)__/g;
  let pos = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > pos) out.push(text.slice(pos, m.index));
    if (m[1] !== undefined || m[3] !== undefined) out.push(<strong key={k++}>{m[1] ?? m[3]}</strong>);
    else out.push(<em key={k++}>{m[2]}</em>);
    pos = m.index + m[0].length;
  }
  if (pos < text.length) out.push(text.slice(pos));
  return out;
}

export function Markdown({ source }: { source: string }) {
  return (
    <div className="md">
      {parseMarkdown(source).map((b, i) => {
        if (b.type === 'h') {
          const Tag = (`h${b.level}` as 'h1' | 'h2' | 'h3');
          return <Tag key={i}>{inline(b.text)}</Tag>;
        }
        if (b.type === 'p') return <p key={i}>{inline(b.text)}</p>;
        const List = b.ordered ? 'ol' : 'ul';
        return (
          <List key={i}>
            {b.items.map((it, j) => (
              <li key={j}>
                {inline(it.text)}
                {!!it.sub.length && (
                  <ul>
                    {it.sub.map((s, n) => (
                      <li key={n}>{inline(s)}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

/** Texte brut (sans Markdown), pour copier. */
export function toPlain(md: string): string {
  return md
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/\*(?!\s)(.+?)\*/g, '$1');
}
