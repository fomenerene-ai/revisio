export type Theme = 'auto' | 'light' | 'dark';

let media: MediaQueryList | null = null;
let current: Theme = 'auto';

function resolve(t: Theme): 'light' | 'dark' {
  if (t !== 'auto') return t;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Applique le thème ; en mode auto, suit le réglage du système en direct. */
export function applyTheme(t: Theme): void {
  current = t;
  const r = resolve(t);
  document.documentElement.dataset.theme = r;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', r === 'dark' ? '#17142a' : '#6c4dff');
  if (!media && window.matchMedia) {
    media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', () => current === 'auto' && applyTheme('auto'));
  }
}
