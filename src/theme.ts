export type Theme = 'dark' | 'light';
export function applyTheme(t: Theme): void {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#11151c' : '#f5f3ee');
}
