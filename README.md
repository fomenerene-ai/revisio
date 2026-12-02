# Revisio

Application de révision pour tablette Android, installable (PWA) et utilisable hors ligne.
Importe tes cours, lis-les, surligne, puis laisse Claude en tirer des QCM et des flashcards.

Tout est stocké sur la tablette. Aucun compte, aucun serveur. Seule exception : au moment d'une
génération, le texte des pages choisies part vers l'API Anthropic avec ta propre clé.

## Fonctions

- **Accueil** : cartes à revoir du jour, série, réussite sur 7 jours, semaine d'activité, reprise de lecture, guide de démarrage.
- **Classeur** : dossiers et sous-dossiers, étiquettes, déplacer, renommer, supprimer, glisser-déposer.
- **Formats** : PDF (rendu fidèle), DOCX, TXT, Markdown (texte), images (affichage).
- **Lecteur** : zoom, aller à la page, reprise à la dernière page lue, surlignage en 4 couleurs,
  notes, création d'une flashcard à partir d'une sélection.
- **Recherche plein texte** : dans tous les documents, notes et cartes, insensible aux accents.
- **Génération par Claude** : QCM (4 propositions, une ou plusieurs bonnes réponses, explication)
  ou flashcards, sur une plage de pages ou sur tes seuls surlignages, avec niveau et consignes.
  Les PDF scannés (sans texte) sont envoyés tels quels : Claude lit les pages en image.
- **Résumés par Claude** : cours entier, en résumé court ou en fiche de révision structurée, en français ou en anglais.
  Affichage en direct pendant la rédaction, export PDF (impression), Markdown (.md) ou copie.
- **Langues** : interface en français ou en anglais (Réglages › Langue) ; langue des résumés, QCM et
  flashcards choisie à chaque génération, quelle que soit celle du cours.
- **Révision espacée** : algorithme type SM-2 (À revoir, Difficile, Bien, Facile).
- **Mode examen** : questions et propositions mélangées, chrono, temps limite, note sur 20, correction.
- **Statistiques** : activité sur 30 jours, série, réussite, prévision à 7 jours, détail par dossier et par paquet.
- **Échanges** : sauvegarde complète, partage d'un paquet (.revisio.json), export Anki (texte tabulé),
  import CSV/TSV.

## Installer sur la tablette

1. Ouvrir https://fomenerene-ai.github.io/revisio/ dans **Chrome**.
2. Menu **⋮** puis **Installer l'application**.
3. **Réglages** : coller une clé API créée sur console.anthropic.com, puis **Tester la clé**.

Coût : chaque génération est facturée sur ton compte Anthropic. Modèle par défaut : Claude Opus 5.5.
Sonnet 5.5 et Haiku 5.5 sont proposés dans les Réglages pour réduire le coût.

## Import CSV

- Flashcards : `recto;verso` par ligne (séparateur `;`, `,` ou tabulation).
- QCM : `question;proposition A;proposition B;…;bonnes réponses` avec par exemple `A` ou `A,C`.

## Publication

Le workflow `.github/workflows/deploy.yml` teste chaque push et publie `dist/` sur GitHub Pages à chaque push sur `main`.
Réglage requis une fois : **Settings › Pages › Source : GitHub Actions** (dépôt public pour Pages gratuit).

Revisio a son propre dépôt pour rester distincte de Ménélik Bible : une app publiée sous l'adresse d'une autre
est rattachée à elle par Android (liens et fenêtre partagés).

## Développement

| But               | Commande                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Installer         | `npm install`                                                                               |
| Développement     | `npm run dev` puis http://localhost:5176                                                    |
| Tests unitaires   | `npm test`                                                                                  |
| Types             | `npm run typecheck`                                                                         |
| Build             | `npm run build` (sortie `dist/`)                                                            |
| Parcours complet  | `npm run build && npm run preview`, puis `NODE_PATH=$(npm root -g) node tests/e2e/smoke.mjs` |
| Icônes            | `NODE_PATH=$(npm root -g) node scripts/make-icons.mjs`                                      |

Le parcours complet simule l'API Claude : aucune clé ni aucun crédit nécessaires.

## Carte du code

```
src/lib/db.ts            Schéma Dexie (dossiers, documents, pages, surlignages, paquets, cartes, révisions, examens)
src/lib/importer.ts      Détection du format, extraction du texte par page (pdf.js, mammoth)
src/lib/pdf.ts           Chargement paresseux de pdf.js, worker local
src/lib/ai.ts            Génération Claude : QCM et flashcards (sortie structurée Zod), résumés (Markdown en streaming), langue, repli serveur, erreurs en clair
src/lib/srs.ts           Répétition espacée
src/lib/thumbs.ts        Vignettes (page 1 des PDF, images)
src/ui/global.css        Système visuel : jetons clair/sombre, composants, animations
src/lib/transfer.ts      Sauvegarde, partage, export Anki, import CSV
src/features/home        Accueil (tableau de bord)
src/features/summary     Résumés : génération, lecture, export
src/i18n.ts, i18n-en.ts  Traduction : t('texte français'), dictionnaire anglais (test de complétude)
src/ui/markdown.tsx      Rendu Markdown minimal et sûr des résumés
src/features/library     Classeur, cartes (document avec vignette, dossier, paquet), recherche, choix de dossier
src/features/reader      Lecteur PDF/texte/image, surlignage
src/features/generate    Dialogue de génération
src/features/decks       Liste et détail des paquets, éditeur de carte
src/features/study       Révision espacée, mode examen
src/features/stats       Statistiques
src/features/settings    Clé API, modèle, thème, sauvegarde
```
