# Parlementoscope — Historique & Décisions fondatrices

> Projet créé initialement avec ChatGPT (conversation du 6 décembre 2026, dernier partage le 12 décembre 2026).
> Source : <https://chatgpt.com/share/6b1cff77-ebfc-83ed-9d16-08bf0ed6f30b>
> Ce document conserve tous les détails de la conversation d'origine afin de poursuivre le développement ici.

## Idée d'origine

La question initiale (message utilisateur, 6 déc. 2026) :

> « can you check if in the website of the assemblee national is there a section that lists which deputies have made more interactions during plenary sessions? »

Constat : le site de l'Assemblée nationale ne propose pas de classement direct des députés par nombre d'interventions en séance plénière ; il faut passer par les comptes rendus (data.assemblee-nationale.fr) ou des projets tiers.

## Périmètre fonctionnel demandé

> « can we create a website that compiles this information? The idea is that we list as a "general" section the ranking of which deputies have intervened the most during the current legislatura in the assemblee nationale? Enable two filtering options: one that categorizes the topics the interventions were about (for example: economy, outre-mer, etc); another filtering option will classify the deputies with the commissions they are part of. »

- **Section « générale »** : classement des députés ayant le plus intervenu en séance plénière, pour la **législature en cours** (17ᵉ législature).
- **Filtre 1 — Thématiques** : catégoriser les interventions par sujet (économie, outre-mer, etc.).
- **Filtre 2 — Commissions** : classer les députés selon les commissions dont ils sont membres.

## Choix de construction (énoncés dans la conversation)

> « Let's build Parlementoscope. My choices: visual identity: institutional; language: french; scope: all. Start with a working website prototype. »

| Choix | Valeur |
|---|---|
| Nom | **Parlementoscope** |
| Identité visuelle | **institutionnelle** |
| Langue du site | **français** |
| Périmètre des données | **tout (scope: all)** — l'ensemble des données disponibles, pas un sous-ensemble |
| Livrable initial | prototype de site fonctionnel |

Slogan du dépôt : « Comprendre qui fait vivre le débat parlementaire. »

## Sources de données et intégrations

Décision explicite du 6 déc. 2026 :

> « connect with this MCP https://mcp.code4code.eu/mcp and use this API https://www.tricoteuses.fr/assemblee »

- **MCP** : `https://mcp.code4code.eu/mcp` (serveur MCP « code4 », code4code.eu)
- **API / données** : Tricoteuses — <https://www.tricoteuses.fr/assemblee>
  - Bibliothèque npm : [`@tricoteuses/assemblee`](https://www.npmjs.com/package/@tricoteuses/assemblee)
  - Portails associés : `nosdeputes.tricoteuses.fr`, `service-public.tricoteuses.fr`, dumps `dump.tricoteuses.fr/canutes`
- **Données officielles** : <https://data.assemblee-nationale.fr/> — comptes rendus des débats, dossiers législatifs, amendements, réunions, votes, archives (16ᵉ législature et avant)
- **Documentation parlementaire** : fiches de synthèse de l'AN (n° 29 direction de séance, n° 33 archives et histoire parlementaire, n° 36 site internet de l'AN, n° 50 séance plénière), hackathon AN 2026 (<https://hackathon2026.assemblee-nationale.fr/ressources>)
- **Projets de référence étudiés pendant la conception** :
  - <https://577deputes.fr> (classements d'activité parlementaire, 17ᵉ législature, note méthodologique Zenodo)
  - <https://parlement-clair.fr> (sources, licences et méthodologie)
  - <https://parlementeur.fr> (méthode et sources)
  - data.gouv.fr : « Députés actifs de l'Assemblée nationale », « Historique des députés depuis 2002 »

## Note de schéma (Tricoteuses)

Question posée dans la conversation :

> « what is the difference between "`thematiques`" and "`intervention_thematiques`" on the table? »

La distinction entre les tables `thematiques` et `intervention_thematiques` du schéma Tricoteuses a été clarifiée pendant la session ChatGPT (elle conditionne le filtre par thématiques des interventions). À ré-exploiter telle quelle lors de l'import du code.

## Déploiement

- Dépôt GitHub créé pendant la session (README activé — la question « should I mark the add README on or off ? » a été posée puis tranchée).
- Projet **Vercel** créé en important le dépôt GitHub.
- Site en ligne : **<https://parlementoscope.vercel.app/>** (annonce : « done »).

## État du dépôt GitHub

- `claudiatrujillobusiness-lab/parlementoscope` — dépôt public, taille 0 (aucun code poussé ; seul le README d'origine existe, commit « Initial commit »).
- Le code du prototype n'a jamais été poussé vers GitHub : l'import manuel des fichiers depuis la session ChatGPT reste **à faire**.

## Prochaines étapes héritées de la conversation

1. Importer les fichiers du prototype (structure du site, styles « institutionnels », pages FR).
2. Reconnecter les sources : MCP `mcp.code4code.eu/mcp` et API Tricoteuses (`@tricoteuses/assemblee`).
3. Implémenter la section générale (classement des interventions en plénière, 17ᵉ législature) + les deux filtres (thématiques, commissions).
4. Rebrancher le déploiement Vercel sur les nouveaux commits.
