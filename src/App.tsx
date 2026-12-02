// Coquille : navigation, routes, mise à jour de l'app.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from './lib/db';
import { Icon, Toasts, go, useRoute, type IconName } from './ui/kit';
import { HomeView } from './features/home/HomeView';
import { LibraryView } from './features/library/LibraryView';
import { SearchView } from './features/library/SearchView';
import { ReaderView } from './features/reader/ReaderView';
import { DecksView } from './features/decks/DecksView';
import { DeckView } from './features/decks/DeckView';
import { StudyView } from './features/study/StudyView';
import { ExamView } from './features/study/ExamView';
import { StatsView } from './features/stats/StatsView';
import { SettingsView } from './features/settings/SettingsView';
import { SummaryView } from './features/summary/SummaryView';
import { t, tk, useLang } from './i18n';

const NAV: { to: string; label: string; icon: IconName; match: string[] }[] = [
  { to: '/home', label: tk('Accueil'), icon: 'home', match: ['', 'home'] },
  { to: '/library', label: tk('Classeur'), icon: 'folder', match: ['library', 'search', 'doc', 'summary'] },
  { to: '/decks', label: tk('Réviser'), icon: 'cards', match: ['decks', 'deck', 'study', 'exam'] },
  { to: '/stats', label: tk('Stats'), icon: 'stats', match: ['stats'] },
  { to: '/settings', label: tk('Réglages'), icon: 'gear', match: ['settings'] },
];

function useUpdate() {
  const [update, setUpdate] = useState<null | (() => void)>(null);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    void import('virtual:pwa-register').then(({ registerSW }) => {
      const doUpdate = registerSW({
        onNeedRefresh: () => setUpdate(() => () => void doUpdate(true)),
      });
    });
  }, []);
  return update;
}

export function App() {
  const { path, query } = useRoute();
  const [head = '', id = ''] = path;
  const update = useUpdate();
  const lang = useLang(); // changer de langue remonte les écrans
  const due = useLiveQuery(() => db.cards.where('due').belowOrEqual(Date.now()).count(), [head]);
  const fullscreen = head === 'doc';

  let view;
  switch (head) {
    case '':
    case 'home':
      view = <HomeView />;
      break;
    case 'library':
      view = <LibraryView folderId={query.get('folder')} tag={query.get('tag')} />;
      break;
    case 'search':
      view = <SearchView q={query.get('q') ?? ''} />;
      break;
    case 'doc':
      view = <ReaderView key={id} docId={id} startPage={query.get('page') ? Number(query.get('page')) : null} />;
      break;
    case 'summary':
      view = <SummaryView key={id} docId={id} selected={query.get('id')} />;
      break;
    case 'decks':
      view = <DecksView />;
      break;
    case 'deck':
      view = <DeckView deckId={id} />;
      break;
    case 'study':
      view = <StudyView key={id + query.toString()} deckId={id} practice={query.get('libre') === '1'} />;
      break;
    case 'exam':
      view = <ExamView key={id} deckId={id} />;
      break;
    case 'stats':
      view = <StatsView />;
      break;
    case 'settings':
      view = <SettingsView />;
      break;
    default:
      go('/home');
  }

  return (
    <div className="app" style={fullscreen ? { gridTemplateColumns: '1fr', gridTemplateRows: '1fr' } : undefined}>
      {!fullscreen && (
        <nav className="rail" aria-label={t('Navigation principale')}>
          <a className="logo" href="#/home" aria-label={t('Revisio, accueil')}>
            <img src="./icons/icon-192.png" alt="" />
          </a>
          {NAV.map((n) => (
            <a key={n.to} href={`#${n.to}`} className={n.match.includes(head) ? 'on' : ''}>
              <Icon name={n.icon} />
              {t(n.label)}
              {n.to === '/decks' && !!due && <span className="due">{due}</span>}
            </a>
          ))}
        </nav>
      )}
      <main key={lang}>{view}</main>
      {update && (
        <div className="toasts" style={{ bottom: 90 }}>
          <div className="toast">
            <span className="dot" />
            <span style={{ flex: 1 }}>{t('Nouvelle version disponible.')}</span>
            <button className="btn primary" onClick={update}>{t('Mettre à jour')}</button>
          </div>
        </div>
      )}
      <Toasts />
    </div>
  );
}
