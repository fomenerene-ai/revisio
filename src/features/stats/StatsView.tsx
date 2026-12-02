// Statistiques : activité, réussite, prévisions, détail par dossier et par paquet.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, folderPath } from '../../lib/db';
import { DAY } from '../../lib/srs';
import { Icon, go } from '../../ui/kit';
import { locale, t } from '../../i18n';

const dayKey = (ts: number) => new Date(ts).toISOString().slice(0, 10);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '-');

export function StatsView() {
  const s = useLiveQuery(async () => {
    const now = Date.now();
    const since = now - 30 * DAY;
    const [reviews, cards, decks, folders, exams] = await Promise.all([
      db.reviews.where('ts').above(since).toArray(),
      db.cards.toArray(),
      db.decks.toArray(),
      db.folders.toArray(),
      db.exams.toArray(),
    ]);

    // Activité sur 30 jours
    const perDay = new Map<string, number>();
    for (const r of reviews) perDay.set(dayKey(r.ts), (perDay.get(dayKey(r.ts)) ?? 0) + 1);
    const days = Array.from({ length: 30 }, (_, i) => {
      const k = dayKey(now - (29 - i) * DAY);
      return { k, n: perDay.get(k) ?? 0 };
    });
    let streak = 0;
    for (let i = 0; ; i++) {
      if (perDay.get(dayKey(now - i * DAY))) streak++;
      else if (i > 0 || perDay.size === 0) break;
      if (i > 3650) break;
    }

    // Prévision sur 7 jours
    const forecast = Array.from({ length: 7 }, (_, i) => {
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      const limit = end.getTime() + i * DAY;
      const start = i === 0 ? 0 : limit - DAY;
      return { label: i === 0 ? t('Auj.') : new Date(limit).toLocaleDateString(locale(), { weekday: 'short' }), n: cards.filter((c) => c.due > start && c.due <= limit).length };
    });

    const ok = reviews.filter((r) => r.correct).length;
    const byDeck = decks.map((d) => {
      const dc = cards.filter((c) => c.deckId === d.id);
      const dr = reviews.filter((r) => r.deckId === d.id);
      const de = exams.filter((e) => e.deckId === d.id).sort((a, b) => b.ts - a.ts);
      return {
        deck: d,
        path: folderPath(folders, d.folderId).map((f) => f.name).join(' › ') || t('Racine'),
        total: dc.length,
        seen: dc.filter((c) => c.reps > 0).length,
        mature: dc.filter((c) => c.interval >= 21).length,
        rate: pct(dr.filter((r) => r.correct).length, dr.length),
        lastExam: de[0] ? pct(de[0].score, de[0].total) : '-',
      };
    });
    const byFolder = new Map<string, { total: number; seen: number; ok: number; n: number }>();
    for (const row of byDeck) {
      const f = byFolder.get(row.path) ?? { total: 0, seen: 0, ok: 0, n: 0 };
      const dr = reviews.filter((r) => r.deckId === row.deck.id);
      f.total += row.total;
      f.seen += row.seen;
      f.ok += dr.filter((r) => r.correct).length;
      f.n += dr.length;
      byFolder.set(row.path, f);
    }
    return {
      days,
      streak,
      forecast,
      reviews30: reviews.length,
      rate30: pct(ok, reviews.length),
      totalCards: cards.length,
      mature: cards.filter((c) => c.interval >= 21).length,
      examsCount: exams.length,
      examAvg: exams.length ? pct(exams.reduce((n, e) => n + e.score / e.total, 0), exams.length) : '-',
      byDeck,
      byFolder: [...byFolder.entries()].sort((a, b) => a[0].localeCompare(b[0], 'fr')),
    };
  }, []);

  if (!s) return null;
  const max = Math.max(1, ...s.days.map((d) => d.n));
  const fmax = Math.max(1, ...s.forecast.map((d) => d.n));

  return (
    <div className="page">
      <h1>{t('Ta progression')}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{t('Sur les 30 derniers jours')}</p>
      <div className="card row" style={{ gap: 28, padding: 24, marginBottom: 14 }}>
        <div className="ring lg" style={{ ['--p' as string]: parseInt(s.rate30) || 0, ['--c' as string]: 'var(--ok)' }}>
          <div>
            <b>{s.rate30}</b>
            <span>{t('de réussite')}</span>
          </div>
        </div>
        <div className="grid cols-4" style={{ flex: 1, minWidth: 260 }}>
          <div className="kpi"><div className="ic c-violet"><Icon name="layers" /></div><div><b>{s.reviews30}</b><span>{t('révisions')}</span></div></div>
          <div className="kpi"><div className="ic c-orange"><Icon name="flame" /></div><div><b>{t('{n} j', { n: s.streak })}</b><span>{t('série en cours')}</span></div></div>
          <div className="kpi"><div className="ic c-sun"><Icon name="trophy" /></div><div><b>{s.mature}/{s.totalCards}</b><span>{t('maîtrisées (21 j et plus)')}</span></div></div>
          <div className="kpi"><div className="ic c-sky"><Icon name="timer" /></div><div><b>{s.examAvg}</b><span>{t('moyenne examens ({n})', { n: s.examsCount })}</span></div></div>
        </div>
      </div>

      <h2>{t('Activité quotidienne')}</h2>
      <div className="card">
        <div className="chart" role="img" aria-label={t('Révisions par jour sur 30 jours')}>
          {s.days.map((d) => (
            <div key={d.k} className={d.n ? '' : 'zero'} title={t('{date} : {n} révision(s)', { date: new Date(d.k).toLocaleDateString(locale()), n: d.n })} style={{ height: `${(d.n / max) * 100}%` }} />
          ))}
        </div>
      </div>

      <h2>{t('À revoir les 7 prochains jours')}</h2>
      <div className="card">
        <div className="chart" style={{ height: 90 }}>
          {s.forecast.map((d) => (
            <div key={d.label} title={`${d.n}`} style={{ height: `${(d.n / fmax) * 100}%`, background: 'linear-gradient(180deg, var(--accent), #ffd97a)' }} />
          ))}
        </div>
        <div className="row small muted" style={{ justifyContent: 'space-between', marginTop: 6 }}>
          {s.forecast.map((d) => <span key={d.label}>{d.label} {d.n}</span>)}
        </div>
      </div>

      <h2>{t('Par dossier')}</h2>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="list">
          <thead><tr><th>{t('Dossier')}</th><th>{t('Éléments')}</th><th>{t('Vus')}</th><th>{t('Réussite 30 j')}</th></tr></thead>
          <tbody>
            {s.byFolder.map(([path, f]) => (
              <tr key={path}>
                <td>{path}</td>
                <td>{f.total}</td>
                <td>
                  <div className="bar" style={{ width: 90 }}><i style={{ width: `${f.total ? (f.seen / f.total) * 100 : 0}%` }} /></div>
                </td>
                <td>{pct(f.ok, f.n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>{t('Par paquet')}</h2>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="list">
          <thead><tr><th>{t('Paquet')}</th><th>{t('Total')}</th><th>{t('Vus')}</th><th>{t('Maîtrisés')}</th><th>{t('Réussite')}</th><th>{t('Dernier examen')}</th></tr></thead>
          <tbody>
            {s.byDeck.map((r) => (
              <tr key={r.deck.id} style={{ cursor: 'pointer' }} onClick={() => go(`/deck/${r.deck.id}`)}>
                <td>{r.deck.name}<div className="muted small">{r.path}</div></td>
                <td>{r.total}</td>
                <td>{r.seen}</td>
                <td>{r.mature}</td>
                <td>{r.rate}</td>
                <td>{r.deck.kind === 'qcm' ? r.lastExam : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
