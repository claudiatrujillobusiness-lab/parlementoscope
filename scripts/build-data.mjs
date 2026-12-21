#!/usr/bin/env node
/**
 * build-data.mjs — pipeline de données Parlementoscope.
 *
 * Télécharge les données officielles ouvertes de l'Assemblée nationale
 * (17e législature), agrège les prises de parole en séance publique
 * par député, et écrit data/parlementoscope.json consommé par lib/data.ts.
 *
 * Sources :
 *  - Comptes rendus de séance (Sycomore/Syceron, XML brut) :
 *      https://data.assemblee-nationale.fr/static/openData/repository/17/vp/syceronbrut/syseron.xml.zip
 *  - Députés actifs, mandats et organes (AMO10, JSON) :
 *      https://data.assemblee-nationale.fr/static/openData/repository/17/amo/deputes_actifs_mandats_actifs_organes/AMO10_deputes_actifs_mandats_actifs_organes.json.zip
 *
 * Règles de comptage (méthodologie MVP, à affiner) :
 *  - une « intervention » = un paragraphe de compte rendu avec un orateur
 *    identifié correspondant à un député en exercice, texte d'au moins
 *    5 mots, hors didascalies (styles « Info ») et hors ouvertures/clôtures ;
 *  - le thème est déduit du point de l'ordre du jour en cours (titre) via
 *    une table de correspondance par mots-clés ;
 *  - les fonctions gouvernementales ne sont pas comptées (orateurs hors
 *    AMO10 ignorés) ;
 *  - les interventions étiquetées « rapporteur » ou « président de commission »
 *    dans les comptes rendus sont exclues ; les suppléants et vice-présidents
 *    ne sont pas exclus sur la seule mention de ces fonctions ;
 *  - toutes les interventions de la présidente de l'Assemblée nationale sont
 *    exclues via data/roles.json.
 *
 * Usage : node scripts/build-data.mjs [--cache DIR]
 * Réutilisation d'un cache local si déjà téléchargé (par défaut /tmp/parlementoscope-cache).
 */

import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileP = promisify(execFile);

const CACHE = (() => {
  const flag = process.argv.indexOf("--cache");
  return flag !== -1 && process.argv[flag + 1] ? path.resolve(process.argv[flag + 1]) : "/tmp/parlementoscope-cache";
})();

let ROLES = {};

const SOURCES = {
  debats: {
    url: "https://data.assemblee-nationale.fr/static/openData/repository/17/vp/syceronbrut/syseron.xml.zip",
    file: "syseron.xml.zip",
  },
  acteurs: {
    url: "https://data.assemblee-nationale.fr/static/openData/repository/17/amo/deputes_actifs_mandats_actifs_organes/AMO10_deputes_actifs_mandats_actifs_organes.json.zip",
    file: "amo10.json.zip",
  },
};

const THEMES = [
  ["Questions au Gouvernement", /\bquestions? au gouvernement\b/i],
  ["Procédure de séance", /\b(suspension|reprise de la séance|rappel au règlement|présidence|ordre du jour|scrutin|dépôt d'une|dépôt d'une motion|élection du|composition du bureau)\b/i],
  ["Économie & finances", /\b(économ|budget|finance|fiscal|impôt|impots|commerce|monnaie|crédit|banque|inflation|pouvoir d'achat|douane|entreprise|concurrence)\b/i],
  ["Outre-mer", /\b(outre-mer|outremer|mayotte|nouvelle-calédonie|calédonie|polynésie|guadeloupe|martinique|réunion|guyane|wallis|saint-pierre|saint-martin)\b/i],
  ["Santé", /\b(santé|hôpital|hospital|médicament|soin|aide à mourir|fin de vie|euthanas|prévention|vaccin|assurance maladie|sécu\b|sécurité sociale)\b/i],
  ["Éducation & jeunesse", /\b(éducation|école|scolaire|étudiant|enseignement|lycée|collège|apprentissage|jeunesse|université|recherche)\b/i],
  ["Environnement & énergie", /\b(environnement|climat|écolog|énerg|agricol|agri\b|eau|biodivers|nucléaire|renouvelable|pollution|chasse|animaux)\b/i],
  ["Sécurité, défense & immigration", /\b(sécurité|intérieur|police|gendarmer|immigration|migrat|asile|justice|prison|pénal|défense|armée|militaire|renseignement)\b/i],
  ["Travail & social", /\b(travail|emploi|chômage|retraite|salaire|salarié|formation professionnelle|pauvreté|solidarité|handicap|famille|enfant|logement|habitat|loyer|urbanisme)\b/i],
  ["Europe & international", /\b(europ|union européenne|international|diplomat|extérieur|coopération|aide au développement|ong|ukraine|gaza|israël|afrique|chine|états-unis)\b/i],
  ["Institutions & démocratie", /\b(constitution|institution|référend|révision|laïcité|corruption|transparence|censure|motion|votation|scrutin|élection|vote)\b/i],
];

function mondayOf(iso) {
  const d = new Date(iso + "T00:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7; // lundi = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function themeForTitle(title) {
  if (!title) return "Autres";
  for (const [name, re] of THEMES) if (re.test(title)) return name;
  return "Autres";
}

function stripTags(s) {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const RAPPORTEUR_QUALITY = /\brapporteur/i;
const COMMISSION_PRESIDENT_QUALITY = /^président[e]?\s+(?:de|des)\s+(?:la\s+|les\s+)?commissions?\b/i;
const SUBSTITUTE_QUALITY = /^suppléant\b/i;

function isExcludedRoleQuality(quality) {
  if (!quality || SUBSTITUTE_QUALITY.test(quality)) return false;
  return RAPPORTEUR_QUALITY.test(quality) || COMMISSION_PRESIDENT_QUALITY.test(quality);
}

async function ensureSource(key, { url, file }) {
  const zipPath = path.join(CACHE, file);
  try {
    await stat(zipPath);
    console.log(`[cache] ${file} déjà présent`);
  } catch {
    console.log(`[download] ${url}`);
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
        await new Promise((r) => setTimeout(r, 3000 * attempt));
      }
    }
  }
  const dir = path.join(CACHE, key);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await execFileP("unzip", ["-q", zipPath, "-d", dir]);
  return dir;
}

async function loadDeputies() {
  const amoDir = await ensureSource("acteurs", SOURCES.acteurs);
  const acteurDir = path.join(amoDir, "json", "acteur");
  const organeDir = path.join(amoDir, "json", "organe");

  // rôles mis à la main (ex. président·e de l'Assemblée), absents de l'AMO10
  try {
    ROLES = JSON.parse(await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "roles.json"), "utf8"));
  } catch {
    ROLES = {};
  }

  // Organes: uid -> {libelle, type}
  const organes = new Map();
  for (const f of await readdir(organeDir)) {
    if (!f.endsWith(".json")) continue;
    const org = JSON.parse(await readFile(path.join(organeDir, f), "utf8")).organe;
    organes.set(org.uid, { libelle: org.libelle, libelleAbrev: org.libelleAbrev, type: org.typeOrgane });
  }

  const deputies = new Map();
  for (const f of await readdir(acteurDir)) {
    if (!f.endsWith(".json")) continue;
    const act = JSON.parse(await readFile(path.join(acteurDir, f), "utf8")).acteur;
    const uid = typeof act.uid === "object" ? act.uid["#text"] : act.uid;
    const ident = act.etatCivil?.ident ?? {};
    const mandats = act.mandats?.mandat ?? [];
    const mands = Array.isArray(mandats) ? mandats : [mandats];

    let groupe = null;
    let groupeAbrev = null;
    const commissions = [];
    for (const m of mands) {
      if (m.dateFin && m.dateFin["@xsi:nil"] !== "true") continue;
      if (m.legislature && m.legislature !== "17") continue;
      const orgRef = m.organes?.organeRef ?? m.organeRef;
      if (!orgRef) continue;
      const org = organes.get(orgRef);
      if (!org) continue;
      if (m.typeOrgane === "GP") {
        groupe = org.libelle;
        groupeAbrev = org.libelleAbrev ?? org.libelle;
      } else if (m.typeOrgane === "COMPER" || m.typeOrgane === "COM") {
        const label = org.libelleAbrev ? `${org.libelleAbrev} (${org.libelle})` : org.libelle;
        if (!commissions.includes(label)) commissions.push(label);
      }
    }

    // mandat parlementaire : celui portant l'élection (les mandats de
    // renouvellement suivants ont souvent une élection vide), le plus récent d'abord
    const parls = mands
      .filter((m) => m["@xsi:type"] === "MandatParlementaire_type" && m.legislature === "17")
      .sort((a, b) => {
        const info = (x) => (x.election?.lieu?.departement || x.election?.lieu?.numDepartement ? 1 : 0);
        if (info(b) !== info(a)) return info(b) - info(a);
        return (b.dateDebut ?? "").localeCompare(a.dateDebut ?? "");
      });
    const parlementaire = parls[0];
    if (!parlementaire) continue; // pas un député en exercice (17e)

    const lieu = parlementaire.election?.lieu ?? {};
    const departement = lieu.departement ?? (lieu.numDepartement ? `Dépt ${lieu.numDepartement}` : null);
    deputies.set(uid, {
      id: uid,
      civ: ident.civ ?? "",
      nom: `${ident.prenom ?? ""} ${ident.nom ?? ""}`.trim(),
      nomFamille: ident.nom ?? "",
      departement,
      circonscription: lieu.numCirco && departement
        ? `${departement} — ${lieu.numCirco}e`
        : null,
      groupe,
      groupeAbrev,
      commissions,
      interventions: 0,
      mots: 0,
      themes: {},
      pointTitles: {},
      weekly: {},
      role: ROLES[uid]?.role ?? null,
      excludeFromRanking: ROLES[uid]?.excludeFromRanking === true,
    });
  }
  return deputies;
}

async function countInterventions(deputies) {
  const debatsDir = await ensureSource("debats", SOURCES.debats);
  const crDir = path.join(debatsDir, "xml", "compteRendu");
  const files = (await readdir(crDir)).filter((f) => f.endsWith(".xml"));
  console.log(`[comptes rendus] ${files.length} séances à analyser`);

  let seances = 0;
  let dateMin = null;
  let dateMax = null;
  let interventionsTotal = 0;
  const weekly = new Map(); // début de semaine (lundi, ISO) -> total

  for (const f of files) {
    const xml = await readFile(path.join(crDir, f), "utf8");

    const dateM = xml.match(/<dateSeance>(\d{4})(\d{2})(\d{2})/);
    let weekStart = null;
    if (dateM) {
      const iso = `${dateM[1]}-${dateM[2]}-${dateM[3]}`;
      if (dateMin === null || iso < dateMin) dateMin = iso;
      if (dateMax === null || iso > dateMax) dateMax = iso;
      weekStart = mondayOf(iso);
    }
    seances++;

    // pile des points en cours (nivpoint -> {title, theme})
    const pointStack = new Map();
    let deepestNiv = 0;
    let lastNamedTheme = null; // dernier thème identifié dans la séance (retombée)

    // groupe d'intervention en cours : paragraphes consécutifs du même orateur
    // dans le même point = une seule prise de parole
    let group = null;

    const closeGroup = () => {
      if (!group) return;
      const dep = group.dep;
      dep.interventions += 1;
      dep.mots += group.words;
      interventionsTotal++;
      if (weekStart) {
        weekly.set(weekStart, (weekly.get(weekStart) ?? 0) + 1);
        dep.weekly[weekStart] = (dep.weekly[weekStart] ?? 0) + 1;
      }
      dep.themes[group.theme] = (dep.themes[group.theme] ?? 0) + 1;
      if (group.title) {
        const key = group.title.length > 120 ? group.title.slice(0, 117) + "…" : group.title;
        dep.pointTitles[key] = (dep.pointTitles[key] ?? 0) + 1;
      }
      if (weekStart) {
        weekly.set(weekStart, (weekly.get(weekStart) ?? 0) + 1);
        dep.weekly[weekStart] = (dep.weekly[weekStart] ?? 0) + 1;
      }
      group = null;
    };

    const openRe = /<(point|paragraphe)\b([^>]*)>/g;
    let m;
    while ((m = openRe.exec(xml)) !== null) {
      const tag = m[1];
      const attrs = m[2];
      if (tag === "point") {
        // titre du point : premier <texte> apparaissant avant toute balise point/paragraphe imbriquée
        const rest = xml.slice(m.index, m.index + 6000);
        const stop = rest.search(/<(point|paragraphe)\b[^>]*>/);
        const scope = stop > 0 ? rest.slice(0, stop) : rest;
        const txt = scope.match(/<texte[^>]*>([\s\S]*?)<\/texte>/);
        const title = txt ? stripTags(txt[1]) : null;

        const nivM = attrs.match(/nivpoint="(\d+)"/);
        const niv = nivM ? parseInt(nivM[1], 10) : deepestNiv + 1;
        deepestNiv = niv;
        for (const k of [...pointStack.keys()]) if (k >= niv) pointStack.delete(k);
        pointStack.set(niv, { title, theme: themeForTitle(title) });
        closeGroup(); // changement de point -> nouvelle prise de parole
        continue;
      }
      // paragraphe : extraire jusqu'à </paragraphe>
      const end = xml.indexOf("</paragraphe>", m.index);
      if (end === -1) continue;
      const body = xml.slice(m.index, end);

      if (/code_style="Info/.test(attrs)) continue; // didascalies
      if (/code_grammaire="(?:OUV_SEAN|CL_SEAN|PAUSE|INC)/.test(attrs)) continue;
      const idM = attrs.match(/id_acteur="(PA\d+)"/);
      if (!idM) continue;
      const dep = deputies.get(idM[1]);
      if (!dep) continue; // ministre, fonctionnaire… pas un député en exercice
      if (dep.excludeFromRanking) continue;
      const qualityM = body.match(/<qualite(?:\s[^>]*)?>([\s\S]*?)<\/qualite>/);
      const quality = qualityM ? stripTags(qualityM[1]) : "";
      if (isExcludedRoleQuality(quality)) continue;

      const texteM = body.match(/<texte[^>]*>([\s\S]*?)<\/texte>/);
      if (!texteM) continue;
      const text = stripTags(texteM[1]);
      const words = text ? text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
      if (words < 5) continue;

      // thème : point le plus profond avec un titre thématique,
      // sinon hérite du point parent, sinon retombée séance, sinon « Autres »
      let theme = "Autres";
      let title = null;
      for (const niv of [...pointStack.keys()].sort((a, b) => b - a)) {
        const p = pointStack.get(niv);
        if (!p) continue;
        if (p.theme && p.theme !== "Autres") {
          theme = p.theme;
          title = p.title;
          break;
        }
        if (!title && p.title) title = p.title;
      }
      if (theme === "Autres" && lastNamedTheme) theme = lastNamedTheme;
      if (theme !== "Autres" && theme !== "Procédure de séance") lastNamedTheme = theme;

      // regroupement : paragraphes consécutifs du même député dans le même point
      const sameOrateur =
        group && group.dep === dep && group.title === (title ?? null);
      if (sameOrateur) {
        group.words += words;
      } else {
        closeGroup();
        group = { dep, words, theme, title: title ?? null };
      }
    }
    closeGroup();
  }
  return { seances, dateMin, dateMax, interventionsTotal, weekly };
}

async function main() {
  const deputies = await loadDeputies();
  console.log(`[députés] ${deputies.size} députés en exercice (17e législature)`);
  const meta = await countInterventions(deputies);
  console.log(`[interventions] ${meta.interventionsTotal} prises de parole comptées`);

  // série hebdomadaire continue (trous = semaines sans séance)
  const weekKeys = [...meta.weekly.keys()].sort();
  const weeklySeries = [];
  if (weekKeys.length > 0) {
    let cursor = weekKeys[0];
    const last = weekKeys[weekKeys.length - 1];
    while (cursor <= last) {
      weeklySeries.push({ debut: cursor, fin: addDays(cursor, 6), total: meta.weekly.get(cursor) ?? 0 });
      cursor = addDays(cursor, 7);
    }
  }
  const recentWeeks = weeklySeries.slice(-8).map((w) => w.debut);

  const list = [...deputies.values()]
    .filter((d) => !d.excludeFromRanking && (d.interventions > 0 || d.commissions.length > 0))
    .map((d) => ({
      id: d.id,
      civ: d.civ,
      nom: d.nom,
      departement: d.departement,
      circonscription: d.circonscription,
      groupe: d.groupe,
      groupeAbrev: d.groupeAbrev,
      role: d.role,
      commissions: d.commissions,
      interventions: d.interventions,
      mots: d.mots,
      themes: d.themes,
      topPoints: Object.entries(d.pointTitles)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5),
      semainesRecentes: recentWeeks.map((k) => d.weekly[k] ?? 0),
    }))
    .sort((a, b) => b.interventions - a.interventions);

  const themeTotals = {};
  for (const d of list) for (const [t, n] of Object.entries(d.themes)) themeTotals[t] = (themeTotals[t] ?? 0) + n;

  const out = {
    generatedAt: new Date().toISOString(),
    source: {
      nom: "Assemblée nationale — données ouvertes (Sycomore / comptes rendus de séance, AMO10)",
      urls: [SOURCES.debats.url, SOURCES.acteurs.url],
    },
    legislature: 17,
    couverture: {
      seancesAnalysees: meta.seances,
      datePremiereSeance: meta.dateMin,
      dateDerniereSeance: meta.dateMax,
      interventionsComptees: meta.interventionsTotal,
    },
    methodologie: {
      unite: "paragraphes de prise de parole attribués à un député en exercice (≥ 5 mots)",
      exclusions: [
        "didascalies et indications de séance",
        "ouvertures/clôtures de séance sans débat",
        "orateurs non députés (ministres, fonctionnaires)",
        "interventions étiquetées rapporteur ou président de commission dans les comptes rendus",
        "toutes les interventions de Yaël Braun-Pivet, présidente de l'Assemblée nationale",
      ],
      limites: ["les interventions des autres président(e)s de séance (député[e]s) sont comptées", "le thème est déduit du point de l'ordre du jour, pas du contenu du discours"],
    },
    themes: Object.entries(themeTotals).sort((a, b) => b[1] - a[1]),
    semaines: weeklySeries,
    deputes: list,
  };

  await mkdir("data", { recursive: true });
  await writeFile("data/parlementoscope.json", JSON.stringify(out, null, 1));
  console.log(`[écrit] data/parlementoscope.json (${list.length} députés)`);

  // Nettoyage du cache volumineux
  await rm(path.join(CACHE, "debats"), { recursive: true, force: true });
  await rm(path.join(CACHE, "acteurs"), { recursive: true, force: true });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
