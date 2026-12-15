# Parlementoscope

Observatoire citoyen de l’activité parlementaire des députés de l’Assemblée nationale française.

## État du projet

Le site affiche désormais des **données réelles** : comptes rendus de séance publique de la 17e législature (Assemblée nationale, données ouvertes), agrégés par le pipeline `scripts/build-data.mjs` dans `data/parlementoscope.json`.

## Mettre à jour les données

```bash
node scripts/build-data.mjs
```

Télécharge les jeux de données officiels (comptes rendus Syceron + AMO10), agrège les prises de parole par député (thématiques, commissions, groupes) et réécrit `data/parlementoscope.json`. Committer le JSON généré ; le site est statique et se redéploie à chaque push.

## Fonctionnalités

- Classement des députés par prises de parole en séance publique (17e législature)
- Recherche par nom, groupe ou département
- Filtres thématiques (déduits des points de l'ordre du jour) et par commission permanente
- Méthodologie documentée et pipeline réexécutable publiquement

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

Les règles de comptage sont documentées dans `scripts/build-data.mjs` (en-tête) et affichées sur le site. Elles seront affinées avant toute interprétation politique des classements.

## Méthodologie à finaliser

Ne pas assimiler automatiquement nombre d'interventions, temps de parole, présence, amendements et activité en commission. Définir les unités de comptage, traiter les doublons et publier la période couverte. Les interventions en séance et en commission doivent rester distinguables.
