# Parlementoscope

Observatoire citoyen de l’activité parlementaire des députés de l’Assemblée nationale française.

## État du projet

Cette archive contient un **prototype Next.js autonome** avec données fictives clairement identifiées. Elle n'est pas une copie du dépôt GitHub existant et n'est pas encore connectée aux données officielles de l'Assemblée nationale ou de Tricoteuses.

## Fonctionnalités du prototype

- Classement des députés
- Recherche par nom ou groupe
- Filtres thématiques et par commission
- Vue d'ensemble, séance publique et commissions
- Indicateurs d'activité illustratifs
- Méthodologie et avertissement sur les données de démonstration

## Démarrer en local

Prérequis : Node.js 18.17+ et npm.

```bash
npm install
npm run dev
```

Ouvrir http://localhost:3000.

Pour vérifier la compilation :

```bash
npm run build
```

## Déploiement Vercel

1. Importer ce dossier dans un nouveau dépôt GitHub, ou remplacer les fichiers du dépôt existant après sauvegarde.
2. Dans Vercel, importer le dépôt GitHub.
3. Framework : Next.js ; commande de build : `npm run build`.
4. Aucun secret ni variable d'environnement n'est nécessaire pour le prototype.

## Modèle de données proposé

Voir `sql/schema.sql`. Les tables `thematiques` contiennent le référentiel des sujets ; `intervention_thematiques` relie chaque intervention à un ou plusieurs sujets (relation plusieurs-à-plusieurs).

## Sources envisagées

- Assemblée nationale : https://www.assemblee-nationale.fr/
- Tricoteuses : https://www.tricoteuses.fr/assemblee

Les sources, règles de collecte, dates de mise à jour et règles de classification devront être documentées avant toute publication de classements réels.

## Méthodologie à finaliser

Ne pas assimiler automatiquement nombre d'interventions, temps de parole, présence, amendements et activité en commission. Définir les unités de comptage, traiter les doublons et publier la période couverte. Les interventions en séance et en commission doivent rester distinguables.
