// Accueil : révisions du jour, série, progression, reprise de lecture, prise en main.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { db, getSetting } from '../../lib/db';
import { DAY } from '../../lib/srs';
import { ensureThumbs } from '../../lib/thumbs';
import { Icon, go, plural, type IconName } from '../../ui/kit';
import { DeckCard, DocCard } from '../library/Cards';
import { importMany, ACCEPT } from '../library/LibraryView';
import { pickFiles } from '../../ui/kit';
import { locale, t } from '../../i18n';

const dayKey = (ts: number) => new Date(ts).toDateString();

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return t('Bonne nuit');
  if (h < 18) return t('Bonjour');
  return t('Bonsoir');
}

export function HomeView() {
  const data = useLiveQuery(async () => {
    const now = Date.now();
    const [cards, decks, docs, reviews, hasKey] = await Promise.all([
      db.cards.toArray(),
      db.decks.toArray(),
      db.docs.toArray(),
      db.reviews.where('ts').above(now - 60 * DAY).toArray(),
      getSetting('apiKey', '').then(Boolean),
    ]);
    const due = cards.filter((c) => c.due <= now);
    const days = new Set(reviews.map((r) => dayKey(r.ts)));
    let streak = 0;
    for (let i = days.has(dayKey(now)) ? 0 : 1; days.has(dayKey(now - i * DAY)); i++) streak++;
    const week = Array.from({ length: 7 }, (_, i) => {
      const ts = now - (6 - i) * DAY;
      return { label: new Date(ts).toLocaleDateString(locale(), { weekday: 'short' }).replace('.', ''), on: days.has(dayKey(ts)), today: i === 6 };
    });
    const last7 = reviews.filter((r) => r.ts > now - 7 * DAY);
    const rate = last7.length ? Math.round((last7.filter((r) => r.correct).length / last7.length) * 100) : null;
    const dueByDeck = new Map<string, number>();
    const totalByDeck = new Map<string, number>();
    for (const c of cards) {
      totalByDeck.set(c.deckId, (totalByDeck.get(c.deckId) ?? 0) + 1);
      if (c.due <= now) dueByDeck.set(c.deckId, (dueByDeck.get(c.deckId) ?? 0) + 1);
    }
    const recentDocs = docs.filter((d) => d.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));
    const fallbackDocs = docs.sort((a, b) => b.createdAt - a.createdAt);
    const topDecks = decks
      .map((d) => ({ deck: d, due: dueByDeck.get(d.id) ?? 0, total: totalByDeck.get(d.id) ?? 0 }))
      .sort((a, b) => b.due - a.due || b.deck.createdAt - a.deck.createdAt)
      .slice(0, 4);
    return {
      due: due.length,
      dueDecks: new Set(due.map((c) => c.deckId)).size,
      streak,
      week,
      rate,
      mastered: cards.filter((c) => c.interval >= 21).length,
      totalCards: cards.length,
      docsCount: docs.length,
      recentDocs: (recentDocs.length ? recentDocs : fallbackDocs).slice(0, 4),
      topDecks,
      onboarding: [
        { done: hasKey, label: t('Ajoute ta clé Claude'), hint: t('Réglages › Claude'), to: '/settings' },
        { done: docs.length > 0, label: t('Importe un cours'), hint: t('PDF, Word, texte'), to: '/library' },
        { done: decks.length > 0, label: t('Génère un QCM'), hint: t('Bouton « Générer » du lecteur'), to: '/library' },
        { done: reviews.length > 0, label: t('Fais ta 1re révision'), hint: t('Onglet Réviser'), to: '/decks' },
      ],
    };
  }, []);

  useEffect(() => {
    if (data?.recentDocs.length) void ensureThumbs(data.recentDocs);
  }, [data?.recentDocs]);

  if (!data) return null;
  const onboardingLeft = data.onboarding.filter((s) => !s.done).length;
  const today = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });

  const kpis: { icon: IconName; cls: string; value: string; label: string }[] = [
    { icon: 'flame', cls: 'c-orange', value: t('{n} j', { n: data.streak }), label: t('série en cours') },
    { icon: 'target', cls: 'c-mint', value: data.rate === null ? '-' : `${data.rate} %`, label: t('réussite sur 7 jours') },
    { icon: 'trophy', cls: 'c-sun', value: `${data.mastered}`, label: t('maîtrisées sur {n}', { n: data.totalCards }) },
    { icon: 'book', cls: 'c-sky', value: `${data.docsCount}`, label: t(data.docsCount > 1 ? 'documents' : 'document') },
  ];

  return (
    <div className="page">
      <div className="eyebrow" style={{ marginBottom: 6 }}>{today}</div>

      <section className="hero" aria-label={t('Révisions du jour')}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h1>{greeting()} 👋</h1>
          {data.totalCards === 0 ? (
            <>
              <p>{t("Importe un cours, Claude en tire des QCM et des flashcards. Tu révises, l'app retient pour toi quand revoir chaque notion.")}</p>
              <button className="btn sun lg" onClick={async () => importMany(await pickFiles(ACCEPT), null)}>
                <Icon name="upload" /> {t('Importer mon premier cours')}
              </button>
            </>
          ) : data.due > 0 ? (
            <>
              <p>
                {t('{cards} dans {decks}. Une dizaine de minutes suffit.', { cards: plural(data.due, 'carte t’attend', 'cartes t’attendent'), decks: plural(data.dueDecks, 'paquet', 'paquets') })}
              </p>
              <button className="btn sun lg" onClick={() => go('/study/all')}>
                <Icon name="play" /> {t('Commencer la révision')}
              </button>
            </>
          ) : (
            <>
              <p>{t("Tout est à jour pour aujourd'hui. Bravo ! Tu peux lire un cours ou t'entraîner librement.")}</p>
              <button className="btn sun lg" onClick={() => go('/decks')}>
                <Icon name="cards" /> {t('Voir mes paquets')}
              </button>
            </>
          )}
        </div>
        {data.totalCards > 0 && (
          <div className="big">
            {data.due}
            <small>{t('à revoir')}</small>
          </div>
        )}
      </section>

      <div className="grid cols-4" style={{ marginTop: 18 }}>
        {kpis.map((k) => (
          <div key={k.label} className="card kpi">
            <div className={`ic ${k.cls}`}>
              <Icon name={k.icon} />
            </div>
            <div>
              <b>{k.value}</b>
              <span>{k.label}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="row" style={{ marginBottom: 6 }}>
          <b>{t('Cette semaine')}</b>
          <span className="spacer" />
          <span className="muted small">{t('{n}/7 jours actifs', { n: data.week.filter((d) => d.on).length })}</span>
        </div>
        <div className="week">
          {data.week.map((d, i) => (
            <div key={i} className={`d ${d.on ? 'on' : ''} ${d.today ? 'today' : ''}`}>
              {d.label}
              <i>{d.on ? '🔥' : ''}</i>
            </div>
          ))}
        </div>
      </div>

      {onboardingLeft > 0 && (
        <>
          <h2>{t('Bien démarrer')} <span className="count">{4 - onboardingLeft}/4</span></h2>
          <div className="card steps">
            {data.onboarding.map((s, i) => (
              <div key={s.label} className={`step ${s.done ? 'done' : ''}`} role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => go(s.to)}>
                <span className={`n ${s.done ? '' : 'c-violet'}`}>{s.done ? '✓' : i + 1}</span>
                <div>
                  <b style={{ textDecoration: s.done ? 'line-through' : undefined, opacity: s.done ? 0.6 : 1 }}>{s.label}</b>
                  <span className="muted small">{s.hint}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {data.topDecks.length > 0 && (
        <>
          <h2>
            {t('Tes paquets')}
            <span className="spacer" />
            <button className="btn ghost small" onClick={() => go('/decks')}>{t('Tout voir')}</button>
          </h2>
          <div className="grid">
            {data.topDecks.map((d) => (
              <DeckCard key={d.deck.id} deck={d.deck} due={d.due} total={d.total} />
            ))}
          </div>
        </>
      )}

      {data.recentDocs.length > 0 && (
        <>
          <h2>
            {t('Reprendre la lecture')}
            <span className="spacer" />
            <button className="btn ghost small" onClick={() => go('/library')}>{t('Classeur')}</button>
          </h2>
          <div className="grid">
            {data.recentDocs.map((d) => (
              <DocCard key={d.id} doc={d} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
