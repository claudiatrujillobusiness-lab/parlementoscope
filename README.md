# Parlementoscope

Observatoire citoyen de l’activité parlementaire des députés de l’Assemblée nationale française.

## Fonctionnalités

- Classement mensuel des députés selon leurs prises de parole en séance publique et en commission de la 17e législature.
- Colonne « Lieu principal » indiquant la séance publique ou la commission où le député a le plus pris la parole, avec le sujet associé.
- Classement des députés selon le nombre de dossiers de lois et projets de loi pour lesquels ils ont été nommés rapporteur officiel.
- Recherche par nom, groupe ou département.
- Filtres par thématique et par commission permanente.
- Méthodologie documentée et scripts de génération réexécutables.

Yaël Braun-Pivet, présidente de l’Assemblée nationale, est exclue des classements des prises de parole et des rapporteurs, en raison de sa fonction institutionnelle.

## Mise à jour des données

```bash
node scripts/build-data.mjs
node scripts/build-rapporteurs.mjs
```

Le premier script télécharge les comptes rendus de séance, l'agenda des réunions et les données AMO10, puis réécrit `data/parlementoscope.json`. Les comptes rendus de commission sont mis en cache dans `/tmp/parlementoscope-cache/commissions` pour éviter de les retélécharger. Le second script télécharge les dossiers législatifs et les données AMO10, puis réécrit `data/rapporteurs.json`.

### Méthode du classement des prises de parole

- La comparaison mensuelle utilise le dernier mois calendaire couvert et le mois calendaire immédiatement précédent ; le mois en cours peut être incomplet.
- Les interventions en séance publique et en commission sont comptées, puis distinguées dans les données.
- Le lieu principal est le lieu et le sujet avec le plus d'interventions comptées pour le député ; il ne repose pas sur la seule appartenance à une commission.
- Les séquences de questions au gouvernement (codes QG, QOSD et QPM), réponses comprises, sont exclues de tous les totaux, thèmes, mois et localisations.
- Les orateurs non députés, les interventions étiquetées rapporteur ou président de commission, les députés titulaires d’un mandat actif de président de commission et Yaël Braun-Pivet sont exclus.
- Les réunions de commission sans compte rendu écrit de débat ne peuvent pas être converties en prises de parole ; elles ne sont pas assimilées à des interventions.

Les exclusions manuelles, notamment celle de la présidente de l’Assemblée nationale, sont définies dans `data/roles.json`.

### Méthode du classement des rapporteurs

- L’unité de comptage est le dossier législatif distinct par député.
- Seules les nominations avec le type exact « rapporteur » sont retenues.
- Les nominations « rapporteur pour avis », « rapporteur spécial » et « rapporteur général » sont exclues.
- Les nominations de l’Assemblée nationale et de la commission mixte paritaire sont incluses ; celles du Sénat sont exclues.
- Sont inclus les projets et propositions de loi, ainsi que les projets de ratification des traités et conventions.
- Seuls les députés en exercice de la 17e législature sont classés.
- La présidente de l’Assemblée nationale est exclue via `data/roles.json`.

Sources officielles :

- [Dossiers législatifs de l’Assemblée nationale](https://data.assemblee-nationale.fr/static/openData/repository/17/loi/dossiers_legislatifs/Dossiers_Legislatifs.json.zip)
- [Députés actifs, mandats et organes](https://data.assemblee-nationale.fr/static/openData/repository/17/amo/deputes_actifs_mandats_actifs_organes/AMO10_deputes_actifs_mandats_actifs_organes.json.zip)
- [Comptes rendus de séance](https://data.assemblee-nationale.fr/static/openData/repository/17/vp/syceronbrut/syseron.xml.zip)
- [Agenda des réunions](https://data.assemblee-nationale.fr/static/openData/repository/17/vp/reunions/Agenda.json.zip)
- [Comptes rendus de commission](https://www.assemblee-nationale.fr/dyn/opendata/)

## Démarrer en local

Prérequis : Node.js 18.17+ et npm.

```bash
npm install
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000).

Pour vérifier la compilation :

```bash
npm run build
```

## Déploiement sur Vercel

1. Importer le dépôt GitHub dans Vercel.
2. Choisir Next.js et la commande de compilation `npm run build`.
3. Aucune variable d’environnement ni secret n’est nécessaire pour le fonctionnement actuel.

## Schéma de données

Voir `sql/schema.sql`. Les tables `thematiques` contiennent le référentiel des sujets ; `intervention_thematiques` relie chaque intervention à un ou plusieurs sujets.

## Limites de la méthode

Ne pas assimiler automatiquement nombre d’interventions, temps de parole, présence, amendements et activité en commission. Les interventions en séance et en commission doivent rester distinguables. Les classements doivent être lus avec leur périmètre et leurs règles de comptage.
