import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { getSetting } from './lib/db';
import { applyTheme, type Theme } from './theme';
import './ui/global.css';

void getSetting<Theme>('theme', 'dark').then(applyTheme);
// Demande discrète de stockage persistant (accordée d'office à une PWA installée sur Chrome).
void navigator.storage?.persist?.();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
