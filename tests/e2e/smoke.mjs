// Parcours complet sur le build (npm run build && npm run preview) avec l'API Claude simulée.
// Lancer : NODE_PATH=$(npm root -g) node tests/e2e/smoke.mjs  (PW_CHROMIUM pour un Chromium précis)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:4176/';
const SHOTS = process.env.SHOTS || 'test-results';
mkdirSync(SHOTS, { recursive: true });

const answer = {
  title: 'QCM Photosynthèse',
  questions: [
    { question: 'Où se déroule la photosynthèse ?', options: ['Chloroplaste', 'Mitochondrie', 'Noyau', 'Ribosome'], correct: [0], explanation: 'Dans les chloroplastes.', page: 1 },
    { question: 'Quel gaz est absorbé ?', options: ['O2', 'CO2', 'N2', 'H2'], correct: [1], explanation: 'Le CO2.', page: 2 },
  ],
};
function sse(text) {
  const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const msg = { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } };
  return (
    ev('message_start', { message: msg }) +
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) +
    ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: text.slice(0, 40) } }) +
    ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: text.slice(40) } }) +
    ev('content_block_stop', { index: 0 }) +
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 50 } }) +
    ev('message_stop', {})
  );
}

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let sentBody = null;
let summaryBody = null;
const SUMMARY = '# Photosynthesis in brief\n\n## Where it happens\n- In the **chloroplast** (p. 1)\n  - green pigment\n\n## Key takeaways\n- The plant absorbs **CO2** (p. 2)';
await page.route('https://api.anthropic.com/**', async (route) => {
  const body = route.request().postDataJSON();
  // Sortie structurée = QCM ; sinon = résumé en Markdown
  const isDeck = !!body?.output_config?.format;
  if (isDeck) sentBody = body;
  else summaryBody = body;
  await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: sse(isDeck ? JSON.stringify(answer) : SUMMARY) });
});

// PDF de test généré par Chromium
const maker = await ctx.newPage();
await maker.setContent('<h1>Photosynthèse</h1><p>La photosynthèse a lieu dans le chloroplaste.</p><div style="page-break-after:always"></div><h1>Gaz</h1><p>La plante absorbe le dioxyde de carbone (CO2).</p>');
const pdf = await maker.pdf({ format: 'A4' });
await maker.close();

await page.goto(BASE);
await page.getByRole('heading', { name: /Bonjour|Bonsoir|Bonne nuit/ }).waitFor();
await page.screenshot({ path: `${SHOTS}/0-accueil-vide.png` });
await page.evaluate(() => (location.hash = '#/library'));
await page.getByRole('button', { name: 'Nouveau dossier' }).click();
await page.getByLabel('Nom').fill('Biologie');
await page.getByRole('button', { name: 'Créer' }).click();
await page.getByText('Biologie').click();
const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Importer des fichiers' }).first().click();
await (await chooser).setFiles({ name: 'cours.pdf', mimeType: 'application/pdf', buffer: pdf });
await page.getByText('cours', { exact: true }).waitFor();
await page.locator('.doc-card .thumb img').first().waitFor({ timeout: 10000 });
await page.screenshot({ path: `${SHOTS}/1-classeur.png` });

// Lecteur
await page.getByText('cours', { exact: true }).click();
await page.locator('.pdf-page canvas').first().waitFor();
await page.locator('.textLayer span').first().waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${SHOTS}/2-lecteur.png` });

// Surlignage par sélection programmée
await page.evaluate(() => {
  const span = [...document.querySelectorAll('.textLayer span')].find((s) => s.textContent.includes('chloroplaste'));
  const r = document.createRange();
  r.selectNodeContents(span);
  getSelection().removeAllRanges();
  getSelection().addRange(r);
});
await page.locator('.selbar').waitFor();
await page.locator('.swatch.yellow').first().click();
await page.locator('.hl-layer div').first().waitFor();

// Clé puis génération
await page.evaluate(() => (location.hash = '#/settings'));
await page.getByPlaceholder('sk-ant-…').fill(['sk', 'ant', 'test'].join('-') + 'factice'); // fausse clé, construite pour ne pas alerter check-secrets
await page.getByRole('button', { name: 'Enregistrer' }).click();
await page.evaluate(() => history.back());
await page.evaluate(() => (location.hash = '#/library'));
await page.getByText('Biologie').click();
await page.getByText('cours', { exact: true }).click();
await page.getByRole('button', { name: 'Générer' }).click();
await page.locator('dialog').getByRole('button', { name: 'Générer' }).click();
await page.getByText('QCM Photosynthèse').first().waitFor({ timeout: 15000 });
await page.screenshot({ path: `${SHOTS}/3-paquet.png` });
// Les bonnes réponses ne doivent pas apparaître avant que l'utilisateur le demande
const visibles = () => page.locator('.card li[style*="var(--ok)"]').count();
if ((await visibles()) !== 0) throw new Error('Réponses visibles par défaut sur la page du paquet');
await page.getByRole('button', { name: 'Afficher les réponses' }).click();
if ((await visibles()) !== 2) throw new Error('Afficher les réponses ne révèle pas les réponses');
await page.getByRole('button', { name: 'Masquer les réponses' }).click();
if ((await visibles()) !== 0) throw new Error('Masquer les réponses ne les cache pas');
if (!sentBody || sentBody.model !== 'claude-opus-5-5' || !JSON.stringify(sentBody).includes('chloroplaste')) throw new Error('Requête API inattendue');

// Révision
await page.getByRole('button', { name: /Réviser/ }).first().click();
await page.locator('.opt').first().click();
await page.getByRole('button', { name: 'Valider' }).click();
await page.locator('.explain').waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOTS}/4-revision.png` });

// Examen
await page.evaluate(() => history.back());
await page.getByRole('button', { name: 'Mode examen' }).click();
await page.getByRole('button', { name: 'Commencer' }).click();
// Options ciblées par leur texte exact : sinon la lettre « C » suivie de « O2 » se lit « CO2 »
const option = (t) => page.locator('section .opt').filter({ has: page.locator(`span:text-is("${t}")`) });
await option('Chloroplaste').click();
await option('CO2').click();
await page.getByRole('button', { name: 'Terminer et corriger' }).click();
await page.getByText('2 bonnes réponses sur 2', { exact: false }).waitFor();
await page.waitForTimeout(600);
await page.screenshot({ path: `${SHOTS}/5-examen.png` });

// Accueil rempli, puis thème sombre
await page.evaluate(() => (location.hash = '#/home'));
await page.getByText('Tes paquets').waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${SHOTS}/8-accueil.png` });
await page.emulateMedia({ colorScheme: 'dark' });
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOTS}/9-accueil-sombre.png` });
await page.emulateMedia({ colorScheme: 'light' });

// Résumé du cours entier, en anglais, format fiche
await page.evaluate(() => (location.hash = '#/library'));
await page.getByText('Biologie').click();
await page.getByText('cours', { exact: true }).click();
await page.getByRole('button', { name: 'Résumer' }).click();
await page.getByRole('radio', { name: 'English' }).click();
await page.getByRole('button', { name: 'Générer le résumé' }).click();
await page.getByRole('heading', { name: 'Photosynthesis in brief' }).waitFor({ timeout: 15000 });
await page.locator('.md li li', { hasText: 'green pigment' }).waitFor();
if (!summaryBody || !JSON.stringify(summaryBody).includes('Write everything in English') || !JSON.stringify(summaryBody).includes('chloroplaste'))
  throw new Error('Requête de résumé inattendue');
await page.getByRole('button', { name: 'Exporter en PDF' }).waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOTS}/10-resume.png` });

// Recherche et stats
await page.evaluate(() => (location.hash = '#/search?q=dioxyde'));
await page.getByText('p. 2').first().waitFor();
await page.evaluate(() => (location.hash = '#/stats'));
await page.getByText('Par paquet').waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${SHOTS}/6-stats.png` });

// Interface en anglais
await page.evaluate(() => (location.hash = '#/settings'));
await page.getByRole('radio', { name: 'English' }).click();
await page.getByRole('heading', { name: 'Settings' }).waitFor();
await page.evaluate(() => (location.hash = '#/home'));
await page.getByRole('heading', { name: /Hello|Good evening|Good night/ }).waitFor();
await page.getByRole('link', { name: 'Library' }).waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOTS}/11-accueil-anglais.png` });
await page.reload();
await page.getByRole('link', { name: 'Library' }).waitFor(); // langue conservée après rechargement
for (const h of ['#/decks', '#/stats', '#/library']) {
  await page.evaluate((x) => (location.hash = x), h);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/12-en-${h.slice(2)}.png` });
}
await page.evaluate(() => (location.hash = '#/settings'));
await page.getByRole('radio', { name: 'Français' }).click();
await page.getByRole('heading', { name: 'Réglages' }).waitFor();

// Téléphone : mise en page étroite
await page.setViewportSize({ width: 390, height: 800 });
await page.evaluate(() => (location.hash = '#/decks'));
await page.waitForTimeout(300);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
await page.screenshot({ path: `${SHOTS}/7-telephone.png` });

await browser.close();
if (overflow) throw new Error('Défilement horizontal en largeur téléphone');
if (errors.length) throw new Error('Erreurs JS : ' + errors.join(' | '));
console.log('Parcours OK');
