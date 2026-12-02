import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { getSetting, type Lang } from './lib/db';
import { setLang } from './i18n';
import { applyTheme, type Theme } from './theme';
import './ui/global.css';

void getSetting<Theme>('theme', 'auto').then(applyTheme);
// Langue chargée avant le premier rendu : pas de passage visible d'une langue à l'autre.
const lang = await getSetting<Lang>('lang', navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en');
setLang(lang);
// Demande discrète de stockage persistant (accordée d'office à une PWA installée sur Chrome).
void navigator.storage?.persist?.();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
