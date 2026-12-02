// Génère les icônes PNG de la PWA depuis public/favicon.svg (rendu Chromium via Playwright).
// Relancer : NODE_PATH=$(npm root -g) node scripts/make-icons.mjs  (PW_CHROMIUM pour un Chromium précis)
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('playwright');

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8');
// Variante « maskable » : fond plein, sans coins arrondis (Android découpe lui-même).
const full = svg.replace('rx="16" fill="url(#bg)"', 'rx="0" fill="url(#bg)"');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const page = await browser.newPage();
for (const [name, size, src] of [
  ['icon-192.png', 192, svg],
  ['icon-512.png', 512, svg],
  ['icon-maskable-512.png', 512, full],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${size}px;height:${size}px;display:block}</style>${src}`);
  await page.screenshot({ path: new URL(`../public/icons/${name}`, import.meta.url).pathname, omitBackground: true });
}
await browser.close();
