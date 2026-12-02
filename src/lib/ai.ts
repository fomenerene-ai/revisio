// Génération avec Claude (appel direct depuis la tablette) : QCM, flashcards et résumés.
// Seul le contenu du document choisi part vers l'API Anthropic, au moment de la génération.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { db, getSetting, uid, type Card, type Deck, type DeckKind, type Doc, type Lang, type Summary, type SummaryKind } from './db';
import { textDensity } from './importer';
import { newSrs } from './srs';
import { t, tk } from '../i18n';

export const MODELS = [
  { id: 'claude-opus-5-5', label: tk('Claude Opus 5.5 (meilleure qualité)') },
  { id: 'claude-sonnet-5-5', label: tk('Claude Sonnet 5.5 (rapide, moins cher)') },
  { id: 'claude-haiku-5-5', label: tk('Claude Haiku 5.5 (très économique)') },
] as const;
export const DEFAULT_MODEL = 'claude-opus-5-5';

const MAX_TEXT_CHARS = 2_000_000; // ~500 k jetons, sous la fenêtre de 1 M
const MAX_PDF_BYTES = 30 * 1024 * 1024; // limite API : 32 Mo par requête
const SCANNED_THRESHOLD = 40; // caractères utiles par page en dessous desquels le PDF est jugé scanné

const FlashSchema = z.object({
  title: z.string().describe('Titre court du paquet, dans la langue demandée'),
  cards: z.array(
    z.object({
      front: z.string().describe('Recto : question ou notion, concise'),
      back: z.string().describe('Verso : réponse exacte et complète, 1 à 4 phrases'),
      page: z.number().int().nullable().describe('Page source, null si inconnue'),
    }),
  ),
});

const QcmSchema = z.object({
  title: z.string().describe('Titre court du QCM, dans la langue demandée'),
  questions: z.array(
    z.object({
      question: z.string(),
      options: z.array(z.string()).describe('4 propositions, sans lettre ni numéro devant'),
      correct: z.array(z.number().int()).describe('Index (à partir de 0) des bonnes propositions'),
      explanation: z.string().describe('Pourquoi la bonne réponse est juste et les autres fausses'),
      page: z.number().int().nullable().describe('Page source, null si inconnue'),
    }),
  ),
});

export type Difficulty = 'facile' | 'moyen' | 'difficile';

export interface GenerateOptions {
  docId: string;
  kind: DeckKind;
  count: number;
  difficulty: Difficulty;
  fromPage: number;
  toPage: number;
  onlyHighlights: boolean;
  multipleAnswers: boolean;
  instructions: string;
  lang: Lang;
  folderId: string | null;
  onProgress?: (msg: string) => void;
  signal?: AbortSignal;
}

export class AiError extends Error {}

export async function makeClient(): Promise<{ client: Anthropic; model: string }> {
  const apiKey = await getSetting<string>('apiKey', '');
  if (!apiKey) throw new AiError(t('Ajoute ta clé API Claude dans Réglages avant de générer.'));
  const model = await getSetting<string>('model', DEFAULT_MODEL);
  // Clé saisie par l'utilisateur, stockée sur sa propre tablette : appel direct autorisé.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
  return { client, model };
}

/** Paramètres communs : repli serveur en cas de refus (sauf Haiku, qui n'en a pas). */
function common(model: string) {
  return {
    model,
    max_tokens: 64000,
    ...(model !== 'claude-haiku-5-5' ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const LANG_RULE: Record<Lang, string> = {
  fr: 'Rédige tout en français, même si le document est dans une autre langue (garde les termes techniques usuels, avec leur traduction entre parenthèses si utile).',
  en: 'Write everything in English, even if the document is in another language (keep usual technical terms, with a translation in brackets when helpful).',
};

/** Contenu envoyé : passages surlignés, texte extrait par page, ou PDF entier s'il est scanné. */
async function documentBlock(
  doc: Doc,
  from: number,
  to: number,
  onlyHighlights: boolean,
  onProgress?: (msg: string) => void,
): Promise<Anthropic.Beta.BetaContentBlockParam> {
  if (onlyHighlights) {
    const hls = (await db.highlights.where('docId').equals(doc.id).toArray())
      .filter((h) => h.page >= from && h.page <= to)
      .sort((a, b) => a.page - b.page);
    if (!hls.length) throw new AiError(t('Aucun surlignage dans cette plage de pages.'));
    const text = hls.map((h) => `[Page ${h.page}] ${h.text}${h.note ? `\n(Note : ${h.note})` : ''}`).join('\n\n');
    return { type: 'text', text: `<passages_surlignes>\n${text}\n</passages_surlignes>` };
  }
  const pages = await db.pages.where('[docId+page]').between([doc.id, from], [doc.id, to], true, true).toArray();
  if (doc.kind === 'pdf' && textDensity(pages) < SCANNED_THRESHOLD) {
    const blob = (await db.blobs.get(doc.id))?.blob;
    if (!blob) throw new AiError(t('Fichier introuvable.'));
    if (blob.size > MAX_PDF_BYTES) throw new AiError(t('PDF scanné trop lourd (plus de 30 Mo) pour être analysé par Claude.'));
    onProgress?.(t('PDF scanné : envoi des pages en image…'));
    return {
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: await blobToBase64(blob) },
      cache_control: { type: 'ephemeral' },
    };
  }
  const text = pages.map((p) => `[Page ${p.page}]\n${p.text}`).join('\n\n');
  if (!text.trim()) throw new AiError(t('Aucun texte dans cette plage.'));
  if (text.length > MAX_TEXT_CHARS) throw new AiError(t('Document trop long pour une seule génération. Réduis le nombre de pages.'));
  return { type: 'text', text: `<document>\n${text}\n</document>`, cache_control: { type: 'ephemeral' } };
}

function instructionsFor(o: GenerateOptions, title: string, scope: string): string {
  const level = {
    facile: 'notions essentielles et définitions',
    moyen: 'compréhension et application des notions',
    difficile: 'raisonnement, pièges fréquents, liens entre notions et détails précis',
  }[o.difficulty];
  const head = [
    `Document : « ${title} ». ${scope}`,
    `Niveau : ${o.difficulty} (${level}).`,
    LANG_RULE[o.lang],
    "Appuie-toi uniquement sur le contenu du document. N'invente aucun fait.",
    'Couvre l’ensemble du contenu demandé, sans doublon, de la notion la plus importante à la plus secondaire.',
    'Indique pour chaque élément la page source quand elle est identifiable (marqueurs [Page N]).',
  ];
  const specific =
    o.kind === 'flash'
      ? [
          `Crée exactement ${o.count} flashcards.`,
          'Recto : une question précise ou une notion à définir. Verso : la réponse, autonome et exacte.',
          'Évite les cartes oui/non et les cartes qui contiennent plusieurs questions.',
        ]
      : [
          `Crée exactement ${o.count} questions de QCM, chacune avec 4 propositions.`,
          o.multipleAnswers
            ? 'Une question peut avoir une ou plusieurs bonnes réponses (au moins une).'
            : 'Chaque question a exactement une bonne réponse.',
          'Distracteurs plausibles, de longueur comparable à la bonne réponse. Pas de « toutes les réponses » ni « aucune ».',
          'Varie la position de la bonne réponse.',
          'L’explication justifie la bonne réponse et réfute brièvement les autres.',
        ];
  const extra = o.instructions.trim() ? [`Consignes de l'utilisateur : ${o.instructions.trim()}`] : [];
  return [...head, ...specific, ...extra].join('\n');
}

function explain(err: unknown): AiError {
  if (err instanceof AiError) return err;
  if (err instanceof Anthropic.APIUserAbortError) return new AiError(t('Génération annulée.'));
  if (err instanceof Anthropic.AuthenticationError) return new AiError(t('Clé API refusée. Vérifie-la dans Réglages.'));
  if (err instanceof Anthropic.PermissionDeniedError)
    return new AiError(t("Cette clé n'a pas accès au modèle choisi. Change de modèle dans Réglages."));
  if (err instanceof Anthropic.RateLimitError)
    return new AiError(t('Trop de requêtes ou crédit épuisé. Réessaie dans une minute ou vérifie ton solde.'));
  if (err instanceof Anthropic.BadRequestError) return new AiError(t("Requête refusée par l'API : {msg}", { msg: err.message }));
  if (err instanceof Anthropic.APIConnectionError)
    return new AiError(t('Pas de connexion internet. La génération demande une connexion.'));
  if (err instanceof Anthropic.APIError)
    return new AiError(t('Erreur du service Claude ({status}). Réessaie plus tard.', { status: err.status ?? '?' }));
  return new AiError(err instanceof Error ? err.message : String(err));
}

export async function generateDeck(o: GenerateOptions): Promise<Deck> {
  const doc = await db.docs.get(o.docId);
  if (!doc) throw new AiError(t('Document introuvable.'));
  const { client, model } = await makeClient();

  const from = Math.max(1, Math.min(o.fromPage, doc.pageCount));
  const to = Math.max(from, Math.min(o.toPage, doc.pageCount));
  const scope = doc.kind === 'pdf' ? `Pages ${from} à ${to} sur ${doc.pageCount}.` : `Sections ${from} à ${to}.`;
  const docBlock = await documentBlock(doc, from, to, o.onlyHighlights, o.onProgress);

  const schema = o.kind === 'flash' ? FlashSchema : QcmSchema;
  o.onProgress?.(t('Connexion à Claude…'));

  let parsed: z.infer<typeof FlashSchema> | z.infer<typeof QcmSchema> | null;
  try {
    const stream = client.beta.messages.stream(
      {
        ...common(model),
        output_config: { effort: 'high', format: betaZodOutputFormat(schema) },
        system:
          "Tu es un enseignant expert qui prépare des supports de révision fidèles au cours fourni. Tu n'utilises que le contenu du document.",
        messages: [{ role: 'user', content: [docBlock, { type: 'text', text: instructionsFor(o, doc.name, scope) }] }],
      },
      { signal: o.signal },
    );
    const marker = o.kind === 'flash' ? '"front"' : '"question"';
    let buf = '';
    let shown = -1;
    stream.on('text', (chunk) => {
      buf += chunk;
      const n = buf.split(marker).length - 1;
      if (n !== shown) {
        shown = n;
        o.onProgress?.(n ? t('Rédaction : {n}/{total}', { n, total: o.count }) : t('Claude analyse le document…'));
      }
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === 'refusal') throw new AiError(t('Claude a refusé de traiter ce document. Essaie une autre plage.'));
    if (msg.stop_reason === 'max_tokens') throw new AiError(t('Réponse trop longue. Réduis le nombre de questions ou de pages.'));
    parsed = msg.parsed_output as typeof parsed;
  } catch (err) {
    throw explain(err);
  }
  if (!parsed) throw new AiError(t('Réponse illisible. Relance la génération.'));

  const now = Date.now();
  const deck: Deck = {
    id: uid(),
    name: parsed.title || doc.name,
    kind: o.kind,
    folderId: o.folderId,
    docId: o.docId,
    tags: [...doc.tags],
    createdAt: now,
  };
  const base = (i: number) => ({ ...newSrs(now), deckId: deck.id, createdAt: now + i });
  let cards: Card[];
  if ('cards' in parsed) {
    cards = parsed.cards
      .filter((c) => c.front.trim() && c.back.trim())
      .map((c, i) => ({
        ...base(i),
        id: uid(),
        front: c.front.trim(),
        back: c.back.trim(),
        options: [],
        correct: [],
        explanation: '',
        sourcePage: c.page,
      }));
  } else {
    cards = parsed.questions
      .map((q) => ({ ...q, correct: q.correct.filter((i) => i >= 0 && i < q.options.length) }))
      .filter((q) => q.question.trim() && q.options.length >= 2 && q.correct.length > 0)
      .map((q, i) => ({
        ...base(i),
        id: uid(),
        front: q.question.trim(),
        back: q.correct.map((k) => q.options[k]).join(' ; '),
        options: q.options.map((s) => s.trim()),
        correct: [...new Set(q.correct)].sort((a, b) => a - b),
        explanation: q.explanation.trim(),
        sourcePage: q.page,
      }));
  }
  if (!cards.length) throw new AiError(t('Aucun élément exploitable dans la réponse. Relance.'));
  await db.transaction('rw', [db.decks, db.cards], async () => {
    await db.decks.add(deck);
    await db.cards.bulkAdd(cards);
  });
  return deck;
}

/* ---------- Résumés ---------- */

const SUMMARY_RULES: Record<SummaryKind, string[]> = {
  court: [
    'Écris un résumé court du cours : 3 à 6 paragraphes, 250 à 450 mots au total.',
    'Commence par une phrase qui dit de quoi parle le cours et à quoi il sert.',
    'Enchaîne les idées principales dans l’ordre du cours, avec les liens logiques entre elles.',
    'Pas de titres de section ni de listes : de la prose claire et fluide. Mets en **gras** les 5 à 10 notions essentielles.',
  ],
  fiche: [
    'Rédige une fiche de révision complète et structurée comme le cours.',
    'Un titre de niveau 2 (##) par grande partie, des titres de niveau 3 (###) pour les sous-parties si utile.',
    'Sous chaque titre : listes à puces concises avec les notions clés, les définitions (terme en **gras** suivi de sa définition), les règles, formules, dates, chiffres et exemples importants.',
    'Termine par une section « ## À retenir » (ou « ## Key takeaways » en anglais) de 5 à 8 puces.',
    'Indique la page source à la fin des puces importantes, sous la forme (p. N).',
  ],
};

export interface SummaryOptions {
  docId: string;
  kind: SummaryKind;
  lang: Lang;
  onText?: (markdown: string) => void;
  onProgress?: (msg: string) => void;
  signal?: AbortSignal;
}

/** Résume le cours entier. Le texte arrive au fil de l'eau (onText), puis le résumé est enregistré. */
export async function generateSummary(o: SummaryOptions): Promise<Summary> {
  const doc = await db.docs.get(o.docId);
  if (!doc) throw new AiError(t('Document introuvable.'));
  if (doc.kind === 'image') throw new AiError(t('Une image ne contient pas de texte à résumer.'));
  const { client, model } = await makeClient();
  const docBlock = await documentBlock(doc, 1, doc.pageCount, false, o.onProgress);
  o.onProgress?.(t('Connexion à Claude…'));
  const prompt = [
    `Document : « ${doc.name} » (${doc.pageCount} pages ou sections).`,
    LANG_RULE[o.lang],
    "Appuie-toi uniquement sur le contenu du document. N'invente rien, ne donne pas d'avis.",
    ...SUMMARY_RULES[o.kind],
    'Format : Markdown simple (titres ##, ###, listes « - », **gras**). Pas de tableau, pas de bloc de code, pas de HTML.',
    'Première ligne : un titre de niveau 1 (#) court pour le résumé. Réponds uniquement avec le résumé.',
  ].join('\n');

  let text = '';
  try {
    const stream = client.beta.messages.stream(
      {
        ...common(model),
        output_config: { effort: o.kind === 'fiche' ? 'high' : 'medium' },
        system: "Tu es un enseignant expert qui rédige des synthèses fidèles et claires du cours fourni, pour aider à réviser.",
        messages: [{ role: 'user', content: [docBlock, { type: 'text', text: prompt }] }],
      },
      { signal: o.signal },
    );
    o.onProgress?.(t('Claude lit le cours…'));
    stream.on('text', (chunk) => {
      text += chunk;
      o.onText?.(text);
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === 'refusal') throw new AiError(t('Claude a refusé de traiter ce document.'));
    // On garde exactement le texte reçu en direct (les blocs de texte finaux le contiennent aussi).
    text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('') || text;
  } catch (err) {
    throw explain(err);
  }
  const markdown = text.trim();
  if (!markdown) throw new AiError(t('Réponse vide. Relance la génération.'));
  const first = markdown.split('\n')[0] ?? '';
  const title = first.startsWith('# ') ? first.slice(2).trim() : doc.name;
  const summary: Summary = {
    id: uid(),
    docId: doc.id,
    kind: o.kind,
    lang: o.lang,
    title,
    markdown,
    model,
    createdAt: Date.now(),
  };
  await db.summaries.add(summary);
  return summary;
}

/** Vérifie la clé avec un appel minimal. */
export async function testKey(): Promise<string> {
  try {
    const { client, model } = await makeClient();
    await client.models.retrieve(model);
    return t('Clé valide, modèle {model} accessible.', { model });
  } catch (err) {
    throw explain(err);
  }
}
