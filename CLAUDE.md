# Revisio : mémoire projet

QCM et flashcards générés par Claude depuis des PDF, lecteur, classeur. PWA 100 % locale (tablette Android).
Voir `README.md` pour les commandes et la carte du code.

## Décisions

- Stack alignée sur Lectio : React 19, TypeScript strict, Vite, vite-plugin-pwa, Dexie.
- Génération : `@anthropic-ai/sdk` appelé depuis le navigateur (`dangerouslyAllowBrowser`), clé saisie
  par l'utilisateur et stockée dans IndexedDB, jamais exportée. Choix utilisateur : pas de proxy.
- Modèle par défaut `claude-opus-5-5`, effort `high`, sortie structurée `betaZodOutputFormat`, streaming,
  `fallbacks: 'default'` (beta `server-side-fallback-2026-07-01`) sauf pour Haiku.
- Bloc document en `cache_control` : régénérer sur la même plage coûte moins cher.
- PDF scanné (moins de 40 caractères utiles par page) : envoi du PDF en base64 (32 Mo max).
- Documents non PDF : découpés en « pages » logiques de 12 paragraphes.
- Surlignage PDF : rectangles en fractions de page. Texte : passage + index de paragraphe.

## Résumés et langues (0.3.0)

- Résumés : table Dexie `summaries` (version 2), cours entier, `court` ou `fiche`, Markdown en streaming sans sortie structurée.
- Langue du contenu (`fr` / `en`) choisie à chaque génération, imposée au modèle par une consigne explicite.
- Interface : `t('texte français')` (ou `tk()` pour une constante traduite au rendu, `plural()` pour les pluriels).
  Toute nouvelle clé doit être ajoutée à `src/i18n-en.ts` : `tests/i18n.test.ts` échoue sinon.
- Langue par défaut : celle de l'appareil (français si elle commence par `fr`, anglais sinon), puis réglage `lang`.

## Identité visuelle (0.2.0)

- Style « éducatif chaleureux » : violet `#6C4DFF` (signature), soleil `#FFC23D`, menthe, corail, ciel, rose.
- Police Nunito (embarquée, `@fontsource-variable/nunito`). Thème automatique, clair ou sombre.
- Jetons dans `src/ui/global.css` (`:root` et `[data-theme='dark']`), composants partagés dans `src/ui/kit.tsx`.

## Conventions

- Interface en français, tutoiement. Jamais de tiret cadratin ou demi-cadratin dans les textes visibles.
- Schéma Dexie : ne jamais modifier `version(1)`, ajouter `version(n+1)` avec migration.
- Cibles tactiles d'au moins 44 px.
