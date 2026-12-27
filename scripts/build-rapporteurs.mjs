#!/usr/bin/env node

import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileP = promisify(execFile);

const CACHE = (() => {
  const flag = process.argv.indexOf("--cache");
  return flag !== -1 && process.argv[flag + 1] ? path.resolve(process.argv[flag + 1]) : "/tmp/parlementoscope-cache";
})();

const SOURCES = {
  dossiers: {
    url: "https://data.assemblee-nationale.fr/static/openData/repository/17/loi/dossiers_legislatifs/Dossiers_Legislatifs.json.zip",
    file: "Dossiers_Legislatifs.json.zip",
  },
  acteurs: {
    url: "https://data.assemblee-nationale.fr/static/openData/repository/17/amo/deputes_actifs_mandats_actifs_organes/AMO10_deputes_actifs_mandats_actifs_organes.json.zip",
    file: "amo10.json.zip",
  },
};

const PROCEDURE_LEGISLATIVE = /\b(projet|proposition) de loi\b|\bprojet de ratification des traités et conventions\b/i;

const asArray = (value) => value == null ? [] : Array.isArray(value) ? value : [value];
const estActif = (mandat) => !mandat.dateFin || mandat.dateFin["@xsi:nil"] === "true";

async function loadExcludedActorIds() {
  const roles = JSON.parse(await readFile(new URL("../data/roles.json", import.meta.url), "utf8"));
  return new Set(Object.entries(roles)
    .filter(([, role]) => role.excludeFromRanking === true)
    .map(([id]) => id));
}

async function ensureSource(key, { url, file }) {
  const zipPath = path.join(CACHE, file);
  try {
    await stat(zipPath);
    console.log(`[cache] ${file} déjà présent`);
  } catch {
    console.log(`[téléchargement] ${url}`);
    await mkdir(CACHE, { recursive: true });
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(url);
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        await pipeline(res.body, createWriteStream(zipPath));
        break;
      } catch (err) {
        if (attempt >= 5) throw err;
        console.log(`  tentative ${attempt} échouée (${err.message}), nouvelle tentative…`);
        await new Promise((resolve) => setTimeout(resolve, 3000 * attempt));
      }
    }
  }
  const dir = path.join(CACHE, key);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await execFileP("unzip", ["-q", zipPath, "-d", dir]);
  return dir;
}

async function loadDeputies(amoDir, excludedActorIds) {
  const organeDir = path.join(amoDir, "json", "organe");
  const acteurDir = path.join(amoDir, "json", "acteur");
  const organes = new Map();

  for (const file of await readdir(organeDir)) {
    if (!file.endsWith(".json")) continue;
    const organe = JSON.parse(await readFile(path.join(organeDir, file), "utf8")).organe;
    organes.set(organe.uid, organe);
  }

  const deputies = new Map();
  for (const file of await readdir(acteurDir)) {
    if (!file.endsWith(".json")) continue;
    const acteur = JSON.parse(await readFile(path.join(acteurDir, file), "utf8")).acteur;
    const uid = typeof acteur.uid === "object" ? acteur.uid["#text"] : acteur.uid;
    if (excludedActorIds.has(uid)) continue;
    const mandats = asArray(acteur.mandats?.mandat);
    const parlementaires = mandats
      .filter((mandat) => mandat["@xsi:type"] === "MandatParlementaire_type" && mandat.legislature === "17" && estActif(mandat))
      .sort((a, b) => {
        const info = (mandat) => mandat.election?.lieu?.departement || mandat.election?.lieu?.numDepartement ? 1 : 0;
        if (info(b) !== info(a)) return info(b) - info(a);
        return (b.dateDebut ?? "").localeCompare(a.dateDebut ?? "");
      });
    const parlementaire = parlementaires[0];
    if (!parlementaire) continue;

    const groupeMandat = mandats.find((mandat) => estActif(mandat) && mandat.legislature === "17" && mandat.typeOrgane === "GP");
    const groupeOrgane = groupeMandat ? organes.get(groupeMandat.organes?.organeRef ?? groupeMandat.organeRef) : null;
    const ident = acteur.etatCivil?.ident ?? {};
    const lieu = parlementaire.election?.lieu ?? {};

    deputies.set(uid, {
      id: uid,
      nom: `${ident.prenom ?? ""} ${ident.nom ?? ""}`.trim(),
      groupe: groupeOrgane?.libelle ?? null,
      groupeAbrev: groupeOrgane?.libelleAbrev ?? groupeOrgane?.libelle ?? null,
      departement: lieu.departement ?? (lieu.numDepartement ? `Dépt ${lieu.numDepartement}` : "Non renseigné"),
      dossiers: new Set(),
    });
  }
  return deputies;
}

function collectDossiers(dossier, deputies, stats, proceduresRetenues) {
  if (dossier.legislature !== "17") return;
  const procedure = dossier.procedureParlementaire?.libelle ?? "";
  if (!PROCEDURE_LEGISLATIVE.test(procedure)) return;

  stats.dossiersLegislatifsAnalyses += 1;
  proceduresRetenues.add(procedure);
  let hasRapporteurOfficiel = false;

  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const value of node) visit(value);
      return;
    }
    if (node["@xsi:type"] === "NominRapporteurs_Type" && (node.codeActe?.startsWith("AN") || node.codeActe?.startsWith("CMP"))) {
      for (const rapporteur of asArray(node.rapporteurs?.rapporteur)) {
        if (rapporteur.typeRapporteur !== "rapporteur" || !rapporteur.acteurRef) continue;
        hasRapporteurOfficiel = true;
        const deputy = deputies.get(rapporteur.acteurRef);
        if (deputy) {
          deputy.dossiers.add(dossier.uid);
          stats.nominationsRetenues += 1;
        } else {
          stats.acteursNonRetenus.add(rapporteur.acteurRef);
        }
      }
    }
    for (const value of Object.values(node)) visit(value);
  };

  visit(dossier.actesLegislatifs);
  if (hasRapporteurOfficiel) stats.dossiersAvecRapporteurOfficiel += 1;
}

async function main() {
  const amoDir = await ensureSource("acteurs", SOURCES.acteurs);
  const excludedActorIds = await loadExcludedActorIds();
  const deputies = await loadDeputies(amoDir, excludedActorIds);
  console.log(`[députés en exercice] ${deputies.size}`);

  const dossiersDir = await ensureSource("dossiers", SOURCES.dossiers);
  const dossierDir = path.join(dossiersDir, "json", "dossierParlementaire");
  const stats = {
    dossiersLegislatifsAnalyses: 0,
    dossiersAvecRapporteurOfficiel: 0,
    nominationsRetenues: 0,
    acteursNonRetenus: new Set(),
  };
  const proceduresRetenues = new Set();

  for (const file of await readdir(dossierDir)) {
    if (!file.endsWith(".json")) continue;
    const dossier = JSON.parse(await readFile(path.join(dossierDir, file), "utf8")).dossierParlementaire;
    if (dossier) collectDossiers(dossier, deputies, stats, proceduresRetenues);
  }

  const list = [...deputies.values()]
    .filter((deputy) => deputy.dossiers.size > 0)
    .map((deputy) => ({
      id: deputy.id,
      nom: deputy.nom,
      groupe: deputy.groupe,
      groupeAbrev: deputy.groupeAbrev,
      departement: deputy.departement,
      dossiersRapporteur: deputy.dossiers.size,
    }))
    .sort((a, b) => b.dossiersRapporteur - a.dossiersRapporteur || a.nom.localeCompare(b.nom, "fr"));

  const out = {
    dateGeneration: new Date().toISOString(),
    legislature: 17,
    source: {
      nom: "Assemblée nationale — dossiers législatifs et députés actifs (données ouvertes)",
      dossiersLegislatifs: SOURCES.dossiers.url,
      deputesActifs: SOURCES.acteurs.url,
    },
    couverture: {
      dossiersLegislatifsAnalyses: stats.dossiersLegislatifsAnalyses,
      dossiersAvecRapporteurOfficiel: stats.dossiersAvecRapporteurOfficiel,
      deputesClasses: list.length,
      acteursNonRetenus: stats.acteursNonRetenus.size,
    },
    methodologie: {
      unite: "dossier législatif distinct par député",
      roleRetenu: "rapporteur",
      chambresRetenues: ["Assemblée nationale", "commission mixte paritaire"],
      proceduresRetenues: [...proceduresRetenues].sort((a, b) => a.localeCompare(b, "fr")),
      exclusions: [
        "les nominations « rapporteur pour avis », « rapporteur spécial » et « rapporteur général »",
        "les résolutions, missions d'information, commissions d'enquête et autres procédures non législatives",
        "les acteurs sans mandat de député en exercice de la 17e législature",
        "la présidente de l'Assemblée nationale, Yaël Braun-Pivet, via data/roles.json",
      ],
    },
    deputes: list,
  };

  await mkdir("data", { recursive: true });
  await writeFile("data/rapporteurs.json", JSON.stringify(out, null, 1));
  console.log(`[écrit] data/rapporteurs.json (${list.length} députés)`);
  console.log(`[contrôle] ${stats.nominationsRetenues} nominations retenues, ${stats.acteursNonRetenus.size} acteurs non retenus`);

  await rm(path.join(CACHE, "dossiers"), { recursive: true, force: true });
  await rm(path.join(CACHE, "acteurs"), { recursive: true, force: true });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
