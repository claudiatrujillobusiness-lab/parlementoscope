# Parlementoscope — Historique et décisions fondatrices

> Projet créé initialement avec ChatGPT (conversation du 6 décembre 2026, dernier partage le 12 décembre 2026).
> Source : <https://chatgpt.com/share/6b1cff77-ebfc-83ed-9d16-08bf0ed6f30b>
> Les citations ci-dessous sont des traductions françaises de la conversation d’origine ; le lien permet de consulter le texte original.

## Idée d’origine

La question initiale (message utilisateur, 6 déc. 2026) :

> « Peux-tu vérifier si, sur le site de l’Assemblée nationale, il existe une section indiquant quels députés ont le plus interagi pendant les séances plénières ? »

Constat : le site de l’Assemblée nationale ne propose pas de classement direct des députés par nombre d’interventions en séance plénière ; il faut passer par les comptes rendus (data.assemblee-nationale.fr) ou des projets tiers.

## Périmètre fonctionnel demandé

> « Pouvons-nous créer un site web qui compile ces informations ? L’idée est de présenter, dans une section "générale", le classement des députés qui sont le plus intervenus pendant la législature en cours à l’Assemblée nationale ? Activer deux options de filtrage : l’une catégorise les thèmes des interventions (par exemple économie, outre-mer, etc.) ; l’autre classe les députés selon les commissions dont ils font partie. »

- **Section « générale »** : classement des députés ayant le plus intervenu en séance plénière, pour la **législature en cours** (17ᵉ législature).
- **Filtre 1 — Thématiques** : catégoriser les interventions par sujet (économie, outre-mer, etc.).
- **Filtre 2 — Commissions** : classer les députés selon les commissions dont ils sont membres.

## Choix de construction (énoncés dans la conversation)

> « Construisons Parlementoscope. Mes choix : identité visuelle institutionnelle ; langue française ; périmètre : toutes les données. Commencer par une version fonctionnelle initiale du site. »

| Choix | Valeur |
|---|---|
| Nom | **Parlementoscope** |
| Identité visuelle | **institutionnelle** |
| Langue du site | **français** |
| Périmètre des données | **toutes les données disponibles**, pas un sous-ensemble |
| Livrable initial | version fonctionnelle initiale du site |

Slogan du dépôt : « Comprendre qui fait vivre le débat parlementaire. »

## Sources de données et intégrations

Décision explicite du 6 déc. 2026 :

> « Connecte-toi à ce MCP https://mcp.code4code.eu/mcp et utilise cette API https://www.tricoteuses.fr/assemblee »

- **MCP** : `https://mcp.code4code.eu/mcp` (serveur MCP « code4 », code4code.eu)
- **Interface et données** : Tricoteuses — <https://www.tricoteuses.fr/assemblee>
  - Bibliothèque npm : [`@tricoteuses/assemblee`](https://www.npmjs.com/package/@tricoteuses/assemblee)
  - Portails associés : `nosdeputes.tricoteuses.fr`, `service-public.tricoteuses.fr`, fichiers de données `dump.tricoteuses.fr/canutes`
- **Données officielles** : <https://data.assemblee-nationale.fr/> — comptes rendus des débats, dossiers législatifs, amendements, réunions, votes, archives (16ᵉ législature et avant)
- **Documentation parlementaire** : fiches de synthèse de l’AN (n° 29 direction de séance, n° 33 archives et histoire parlementaire, n° 36 site internet de l’AN, n° 50 séance plénière), événement de programmation AN 2026 (<https://hackathon2026.assemblee-nationale.fr/ressources>)
- **Projets de référence étudiés pendant la conception** :
  - <https://577deputes.fr> (classements d’activité parlementaire, 17ᵉ législature, note méthodologique Zenodo)
  - <https://parlement-clair.fr> (sources, licences et méthodologie)
  - <https://parlementeur.fr> (méthode et sources)
  - data.gouv.fr : « Députés actifs de l’Assemblée nationale », « Historique des députés depuis 2002 »

## Note de schéma (Tricoteuses)

Question posée dans la conversation :

> « Quelle est la différence entre « thematiques » et « intervention_thematiques » dans la table ? »

La distinction entre les tables `thematiques` et `intervention_thematiques` du schéma Tricoteuses a été clarifiée pendant la session ChatGPT (elle conditionne le filtre par thématiques des interventions). À réexploiter telle quelle lors de l’import du code.

## Déploiement

- Dépôt GitHub créé pendant la session (README activé — la question « Faut-il activer l’option README ? » a été posée puis tranchée).
- Projet **Vercel** créé en important le dépôt GitHub.
- Site en ligne : **<https://parlementoscope.vercel.app/>** (annonce de fin de déploiement).

## État du dépôt GitHub au moment de la conversation initiale

- `claudiatrujillobusiness-lab/parlementoscope` — dépôt public alors vide (aucun code poussé ; seul le README d’origine existait, dans le commit « Initial commit »).
- Le code de la version initiale n’avait alors pas été poussé vers GitHub : l’import manuel des fichiers depuis la session ChatGPT restait **à faire**.

## Prochaines étapes mentionnées dans la conversation initiale

1. Importer les fichiers de la version initiale (structure du site, styles « institutionnels », pages en français).
2. Reconnecter les sources : MCP `mcp.code4code.eu/mcp` et interface Tricoteuses (`@tricoteuses/assemblee`).
3. Implémenter la section générale (classement des interventions en plénière, 17ᵉ législature) et les deux filtres (thématiques, commissions).
4. Rebrancher le déploiement Vercel sur les nouveaux changements.
