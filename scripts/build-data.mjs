#!/usr/bin/env node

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
const COMMISSION_CACHE = path.join(CACHE, "commissions");

let ROLES = {};
let ORGANS = new Map();
let DEPUTY_BY_NAME = new Map();
let KNOWN_ACTOR_NAMES = new Set();

const SOURCES = {
  debats: {
    url: "https://data.assemblee-nationale.fr/static/openData/repository/17/vp/syceronbrut/syseron.xml.zip",
    file: "syseron.xml.zip",
  },
  acteurs: {
    url: "https://data.assemblee-nationale.fr/static/openData/repository/17/amo/deputes_actifs_mandats_actifs_organes/AMO10_deputes_actifs_mandats_actifs_organes.json.zip",
    file: "amo10.json.zip",
  },
  agenda: {
    url: "https://data.assemblee-nationale.fr/static/openData/repository/17/vp/reunions/Agenda.json.zip",
    file: "Agenda.json.zip",
  },
};

const THEMES = [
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

const GOVERNMENT_QUESTION_CODE = /^(?:QG|QOSD|QPM)_/i;
const GOVERNMENT_QUESTION_TITLE = /\bquestions?\s+(?:au|aux)\s+(?:gouvernement|premier\s+ministre)\b|\bquestions?\s+orales?\s+sans\s+d[ée]bat\b/i;
const RAPPORTEUR_QUALITY = /\brapporteur/i;
const COMMISSION_PRESIDENT_QUALITY = /^président[e]?\s+(?:de|des)\s+(?:la\s+|les\s+)?commissions?\b/i;
const SUBSTITUTE_QUALITY = /^suppléant\b/i;

function monthKey(iso) {
  return iso.slice(0, 7);
}

function nextMonth(key) {
  const [year, month] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month, 1));
  return date.toISOString().slice(0, 7);
}

function monthEnd(key) {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

function themeForTitle(title) {
  if (!title) return "Autres";
  for (const [name, re] of THEMES) if (re.test(title)) return name;
  return "Autres";
}

function decodeEntities(value) {
  const named = {
    nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
    eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ocirc: "ô",
    ucirc: "û", icirc: "î", ecirc: "ê", ugrave: "ù", Aacute: "Á",
  };
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === "#") {
      const hex = entity[1]?.toLowerCase() === "x";
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return named[entity] ?? named[entity.toLowerCase()] ?? match;
  });
}

function stripTags(value) {
  return decodeEntities(String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim());
}

function normalizeName(value) {
  return stripTags(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function truncate(value, length = 180) {
  const text = String(value ?? "").trim();
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function countWords(value) {
  return String(value ?? "").split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

function isExcludedRoleQuality(quality) {
  if (!quality || SUBSTITUTE_QUALITY.test(quality)) return false;
  return RAPPORTEUR_QUALITY.test(quality) || COMMISSION_PRESIDENT_QUALITY.test(quality);
}

function addName(index, value, uid) {
  const key = normalizeName(value);
  if (!key) return;
  if (index.has(key) && index.get(key) !== uid) index.set(key, null);
  else index.set(key, uid);
}

function addActorNames(civ, prenom, nom, uid, deputyIndex = null) {
  const names = [`${civ ?? ""} ${prenom ?? ""} ${nom ?? ""}`.trim(), `${prenom ?? ""} ${nom ?? ""}`.trim()];
  for (const name of names) {
    const key = normalizeName(name);
    if (!key) continue;
    KNOWN_ACTOR_NAMES.add(key);
    if (deputyIndex) addName(deputyIndex, name, uid);
  }
}

function organLabel(org) {
  if (!org) return null;
  return org.libelleAbrev ? `${org.libelleAbrev} (${org.libelle})` : org.libelle;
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

async function loadDeputies() {
  const amoDir = await ensureSource("acteurs", SOURCES.acteurs);
  const acteurDir = path.join(amoDir, "json", "acteur");
  const organeDir = path.join(amoDir, "json", "organe");
  ROLES = JSON.parse(await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "roles.json"), "utf8"));

  const organes = new Map();
  for (const file of await readdir(organeDir)) {
    if (!file.endsWith(".json")) continue;
    const org = JSON.parse(await readFile(path.join(organeDir, file), "utf8")).organe;
    organes.set(org.uid, { libelle: org.libelle, libelleAbrev: org.libelleAbrev, type: org.typeOrgane });
  }
  ORGANS = organes;

  const deputies = new Map();
  const deputyByName = new Map();
  for (const file of await readdir(acteurDir)) {
    if (!file.endsWith(".json")) continue;
    const act = JSON.parse(await readFile(path.join(acteurDir, file), "utf8")).acteur;
    const uid = typeof act.uid === "object" ? act.uid["#text"] : act.uid;
    const ident = act.etatCivil?.ident ?? {};
    addActorNames(ident.civ, ident.prenom, ident.nom, uid);
    const mandats = act.mandats?.mandat ?? [];
    const mands = Array.isArray(mandats) ? mandats : [mandats];

    let groupe = null;
    let groupeAbrev = null;
    const commissions = [];
    let commissionPresident = false;
    for (const mandat of mands) {
      if (mandat.dateFin && mandat.dateFin["@xsi:nil"] !== "true") continue;
      if (mandat.legislature && mandat.legislature !== "17") continue;
      const orgRef = mandat.organes?.organeRef ?? mandat.organeRef;
      if (!orgRef) continue;
      const org = organes.get(orgRef);
      if (!org) continue;
      if (mandat.typeOrgane === "GP") {
        groupe = org.libelle;
        groupeAbrev = org.libelleAbrev ?? org.libelle;
      } else if (mandat.typeOrgane === "COMPER" || mandat.typeOrgane === "COM") {
        const label = organLabel(org);
        if (label && !commissions.includes(label)) commissions.push(label);
        if (/^président[e]?$/i.test(mandat.infosQualite?.codeQualite ?? "")) commissionPresident = true;
      }
    }

    const parls = mands
      .filter((mandat) => mandat["@xsi:type"] === "MandatParlementaire_type" && mandat.legislature === "17")
      .sort((a, b) => {
        const info = (value) => (value.election?.lieu?.departement || value.election?.lieu?.numDepartement ? 1 : 0);
        if (info(b) !== info(a)) return info(b) - info(a);
        return (b.dateDebut ?? "").localeCompare(a.dateDebut ?? "");
      });
    const parlementaire = parls[0];
    if (!parlementaire) continue;

    const lieu = parlementaire.election?.lieu ?? {};
    const departement = lieu.departement ?? (lieu.numDepartement ? `Dépt ${lieu.numDepartement}` : null);
    const deputy = {
      id: uid,
      civ: ident.civ ?? "",
      nom: `${ident.prenom ?? ""} ${ident.nom ?? ""}`.trim(),
      nomFamille: ident.nom ?? "",
      departement,
      circonscription: lieu.numCirco && departement ? `${departement} — ${lieu.numCirco}e` : null,
      groupe,
      groupeAbrev,
      commissions,
      commissionPresident,
      interventions: 0,
      interventionsPleniere: 0,
      interventionsCommission: 0,
      mots: 0,
      themes: {},
      pointTitles: {},
      monthly: {},
      locations: {},
      commissionsParlees: {},
      role: ROLES[uid]?.role ?? null,
      excludeFromRanking: ROLES[uid]?.excludeFromRanking === true,
    };
    deputies.set(uid, deputy);
    addActorNames(ident.civ, ident.prenom, ident.nom, uid, deputyByName);
  }
  DEPUTY_BY_NAME = deputyByName;
  return deputies;
}

function newMeta() {
  return {
    seances: 0,
    dateMinSeance: null,
    dateMaxSeance: null,
    dateMinCommission: null,
    dateMaxCommission: null,
    interventionsTotal: 0,
    interventionsPleniere: 0,
    interventionsCommission: 0,
    monthly: new Map(),
    paragraphesQuestionsGouvernementExclus: 0,
    reunionsCommissionAnalysees: 0,
    comptesRendusCommissionAvecDiscours: 0,
    comptesRendusCommissionSansDiscours: 0,
    comptesRendusCommissionIndisponibles: 0,
  };
}

function recordSpeech(dep, speech, meta) {
  const month = monthKey(speech.date);
  dep.interventions += 1;
  dep.mots += speech.words;
  dep.monthly[month] = (dep.monthly[month] ?? 0) + 1;
  dep.themes[speech.theme] = (dep.themes[speech.theme] ?? 0) + 1;
  if (speech.title) {
    const key = truncate(speech.title, 120);
    dep.pointTitles[key] = (dep.pointTitles[key] ?? 0) + 1;
  }
  if (speech.location.type === "commission") {
    dep.interventionsCommission += 1;
    dep.commissionsParlees[speech.location.nom] = (dep.commissionsParlees[speech.location.nom] ?? 0) + 1;
    meta.interventionsCommission += 1;
    if (!meta.dateMinCommission || speech.date < meta.dateMinCommission) meta.dateMinCommission = speech.date;
    if (!meta.dateMaxCommission || speech.date > meta.dateMaxCommission) meta.dateMaxCommission = speech.date;
  } else {
    dep.interventionsPleniere += 1;
    meta.interventionsPleniere += 1;
  }

  const location = speech.location;
  const key = JSON.stringify([location.type, location.nom, location.sujet ?? ""]);
  const previous = dep.locations[key];
  dep.locations[key] = {
    type: location.type,
    nom: location.nom,
    sujet: location.sujet ?? null,
    total: (previous?.total ?? 0) + 1,
  };

  meta.interventionsTotal += 1;
  meta.monthly.set(month, (meta.monthly.get(month) ?? 0) + 1);
}

function pointTitle(xml, start) {
  const rest = xml.slice(start, start + 12000);
  const stop = rest.search(/<(?:point|paragraphe)\b|<\/point>/);
  const scope = stop >= 0 ? rest.slice(0, stop) : rest;
  const match = scope.match(/<texte[^>]*>([\s\S]*?)<\/texte>/);
  return match ? stripTags(match[1]) : null;
}

async function countPlenaryInterventions(deputies, meta) {
  const debatsDir = await ensureSource("debats", SOURCES.debats);
  const crDir = path.join(debatsDir, "xml", "compteRendu");
  const files = (await readdir(crDir)).filter((file) => file.endsWith(".xml")).sort();
  console.log(`[comptes rendus] ${files.length} séances à analyser`);

  for (const file of files) {
    const xml = await readFile(path.join(crDir, file), "utf8");
    const dateMatch = xml.match(/<dateSeance>(\d{4})(\d{2})(\d{2})/);
    if (!dateMatch) continue;
    const iso = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`;
    meta.seances += 1;
    if (!meta.dateMinSeance || iso < meta.dateMinSeance) meta.dateMinSeance = iso;
    if (!meta.dateMaxSeance || iso > meta.dateMaxSeance) meta.dateMaxSeance = iso;

    const pointStack = new Map();
    let pointOrder = [];
    let group = null;
    let lastNamedTheme = null;
    let lastDiscussionTitle = null;
    let lastDiscussionTheme = "Autres";
    const closeGroup = () => {
      if (group) recordSpeech(group.dep, group, meta);
      group = null;
    };

    const tokenRe = /<(\/)?(point|paragraphe)\b([^>]*)>/g;
    let match;
    while ((match = tokenRe.exec(xml)) !== null) {
      const closing = Boolean(match[1]);
      const tag = match[2];
      const attrs = match[3];
      if (tag === "point") {
        closeGroup();
        if (closing) {
          const open = pointOrder.pop();
          if (open) pointStack.delete(open.niv);
          continue;
        }
        const nivMatch = attrs.match(/nivpoint=["'](\d+)["']/);
        const niv = nivMatch ? Number.parseInt(nivMatch[1], 10) : (pointOrder.at(-1)?.niv ?? 0) + 1;
        for (const key of [...pointStack.keys()]) if (key >= niv) pointStack.delete(key);
        pointOrder = pointOrder.filter((point) => point.niv < niv);
        const title = pointTitle(xml, tokenRe.lastIndex);
        const code = attrs.match(/code_grammaire=["']([^"']*)["']/)?.[1] ?? "";
        const parentExcluded = [...pointStack.values()].some((point) => point.excluded);
        const excluded = parentExcluded || GOVERNMENT_QUESTION_CODE.test(code) || GOVERNMENT_QUESTION_TITLE.test(title ?? "");
        const pointTheme = themeForTitle(title);
        if (code === "TITRE_TEXTE_DISCUSSION" && title) {
          lastDiscussionTitle = title;
          lastDiscussionTheme = pointTheme;
        }
        pointStack.set(niv, { niv, title, theme: pointTheme, code, excluded });
        pointOrder.push({ niv });
        continue;
      }
      if (closing) continue;
      const end = xml.indexOf("</paragraphe>", tokenRe.lastIndex);
      if (end === -1) continue;
      const body = xml.slice(tokenRe.lastIndex, end);
      tokenRe.lastIndex = end + "</paragraphe>".length;

      const idMatch = attrs.match(/id_acteur=["'](PA\d+)["']/);
      const dep = idMatch ? deputies.get(idMatch[1]) : null;
      const infoParagraph = /code_style=["']Info/.test(attrs) || /code_grammaire=["'](?:OUV_SEAN|CL_SEAN|PAUSE|INC)/.test(attrs);
      if (infoParagraph) {
        if (group && idMatch && dep !== group.dep) closeGroup();
        continue;
      }
      const pointExcluded = [...pointStack.values()].some((point) => point.excluded);
      const paragraphCode = attrs.match(/code_grammaire=["']([^"']*)["']/)?.[1] ?? "";
      if (pointExcluded || GOVERNMENT_QUESTION_CODE.test(paragraphCode)) {
        if (dep && !dep.excludeFromRanking) meta.paragraphesQuestionsGouvernementExclus += 1;
        closeGroup();
        continue;
      }
      if (!dep || dep.excludeFromRanking || dep.commissionPresident) {
        closeGroup();
        continue;
      }
      if (group && dep !== group.dep) closeGroup();
      const qualityMatch = body.match(/<qualite(?:\s[^>]*)?>([\s\S]*?)<\/qualite>/);
      const quality = qualityMatch ? stripTags(qualityMatch[1]) : "";
      if (isExcludedRoleQuality(quality)) {
        closeGroup();
        continue;
      }
      const textMatch = body.match(/<texte[^>]*>([\s\S]*?)<\/texte>/);
      if (!textMatch) continue;
      const text = stripTags(textMatch[1]);
      const words = countWords(text);
      if (words < 5) continue;

      let theme = "Autres";
      let title = null;
      const points = [...pointStack.keys()].sort((a, b) => b - a).map((niv) => pointStack.get(niv)).filter(Boolean);
      for (const point of points) {
        if (!title && point.title) title = point.title;
        if (point.theme !== "Autres") {
          theme = point.theme;
          title = point.title;
          break;
        }
      }
      const parent = [...points].reverse().find((point) => point.title);
      if (parent) title = parent.title;
      const currentCode = points[0]?.code ?? "";
      const procedurePoint = theme === "Procédure de séance" || /^(?:RAP_REGLEMENT|SUSP_SEANCE|FIN_SEAN)/.test(currentCode);
      if (lastDiscussionTitle && !procedurePoint) {
        title = lastDiscussionTitle;
        if (theme === "Autres") theme = lastDiscussionTheme;
      }
      if (theme === "Autres" && lastNamedTheme) theme = lastNamedTheme;
      if (theme !== "Autres" && theme !== "Procédure de séance") lastNamedTheme = theme;
      const locationTitle = title || lastDiscussionTitle || `Séance du ${iso}`;
      const location = { type: "pleniere", nom: "Séance publique", sujet: locationTitle };
      const locationKey = JSON.stringify([location.type, location.nom, location.sujet]);
      if (group && group.dep === dep && group.locationKey === locationKey && group.theme === theme) {
        group.words += words;
      } else {
        closeGroup();
        group = { dep, words, theme, title: locationTitle, date: iso, location, locationKey };
      }
    }
    closeGroup();
  }
  console.log(`[plénière] ${meta.interventionsPleniere} prises de parole comptées`);
}

function textValue(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") return value["#text"] ?? value.text ?? null;
  return null;
}

function reunionTopic(reunion) {
  const item = reunion.ODJ?.convocationODJ?.item ?? reunion.ODJ?.resumeODJ?.item ?? reunion.ODJ?.pointsODJ?.item;
  return truncate(stripTags(textValue(item) ?? "").replace(/^[\s–-]+/, ""), 180) || null;
}

async function fileExists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

async function downloadToFile(url, destination) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await writeFile(destination, Buffer.from(await response.arrayBuffer()));
      return;
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
}

async function readCommissionMeetings() {
  const agendaDir = await ensureSource("agenda", SOURCES.agenda);
  const reunionDir = path.join(agendaDir, "json", "reunion");
  const files = (await readdir(reunionDir)).filter((file) => file.endsWith(".json")).sort();
  const meetings = new Map();
  for (const file of files) {
    const reunion = JSON.parse(await readFile(path.join(reunionDir, file), "utf8")).reunion;
    if (reunion?.["@xsi:type"] !== "reunionCommission_type" || !reunion.compteRenduRef || !reunion.timeStampDebut) continue;
    const ref = reunion.compteRenduRef;
    if (meetings.has(ref)) continue;
    meetings.set(ref, {
      ref,
      date: reunion.timeStampDebut.slice(0, 10),
      organeRef: reunion.organeReuniRef,
      topic: reunionTopic(reunion),
    });
  }
  return [...meetings.values()].sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
}

async function cacheCommissionReports(meetings) {
  await mkdir(COMMISSION_CACHE, { recursive: true });
  const missing = [];
  const existing = [];
  let failed = 0;
  for (const meeting of meetings) {
    const destination = path.join(COMMISSION_CACHE, `${meeting.ref}.html`);
    if (await fileExists(destination)) existing.push(meeting);
    else if (await fileExists(`${destination}.missing`)) failed += 1;
    else missing.push(meeting);
  }
  let cursor = 0;
  const worker = async () => {
    while (cursor < missing.length) {
      const meeting = missing[cursor++];
      const destination = path.join(COMMISSION_CACHE, `${meeting.ref}.html`);
      try {
        await downloadToFile(`https://www.assemblee-nationale.fr/dyn/opendata/${meeting.ref}.html`, destination);
        await rm(`${destination}.missing`, { force: true });
        existing.push(meeting);
      } catch (error) {
        failed += 1;
        if (error.message === "HTTP 404") await writeFile(`${destination}.missing`, "404");
        console.log(`[commission] ${meeting.ref}: ${error.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, () => worker()));
  console.log(`[commissions] ${existing.length} comptes rendus disponibles, ${failed} indisponibles`);
  return { meetings: existing, failed };
}

function isExcludedCommissionLabel(label) {
  return /\brapporteur(?:e)?\b/i.test(label)
    || /(?:^|\s)(?:le|la)\s+président(?:e)?\b/i.test(label)
    || COMMISSION_PRESIDENT_QUALITY.test(label);
}

function resolveCommissionSpeaker(label, deputies) {
  const original = label.replace(/\.$/, "").trim();
  const withoutGroup = original.replace(/\s*\([^)]*\)\s*$/, "");
  const beforeComma = original.split(",")[0];
  const candidates = [original, withoutGroup, beforeComma];
  for (const candidate of candidates) {
    const bare = candidate.replace(/^(?:M\.|Mme|Monsieur|Madame)\s+/i, "").trim();
    const variants = [
      bare,
      bare.replace(/^(?:le|la)\s+président(?:e)?\s+/i, ""),
      bare.replace(/^(?:le|la)\s+rapporteur(?:e)?\s+/i, ""),
    ];
    for (const variant of variants) {
      const key = normalizeName(variant);
      if (!key) continue;
      if (DEPUTY_BY_NAME.has(key)) {
        const uid = DEPUTY_BY_NAME.get(key);
        if (uid && deputies.has(uid)) return { dep: deputies.get(uid), excluded: isExcludedCommissionLabel(label) };
      }
      if (KNOWN_ACTOR_NAMES.has(key)) return { dep: null, excluded: isExcludedCommissionLabel(label) };
    }
  }
  return { dep: null, excluded: isExcludedCommissionLabel(label) };
}

function looksLikeSpeakerLabel(label) {
  const bare = label.replace(/^(?:M\.|Mme|Monsieur|Madame)\s+/i, "").trim();
  if (/^(?:le|la|les)\s+(?:ministre|rapporteur|rapporteure|président|présidente|gouvernement|commission|groupe)\b/i.test(bare)) return false;
  return label.length <= 140;
}

function parseSpeakerLabel(text, raw, deputies) {
  const match = text.match(/^((?:M\.|Mme|Monsieur|Madame)\s+.{2,160}?\.)(?:\s+|$)([\s\S]*)$/);
  if (!match) return null;
  const label = match[1].slice(0, -1).trim();
  const resolved = resolveCommissionSpeaker(label, deputies);
  const bare = label.replace(/^(?:M\.|Mme|Monsieur|Madame)\s+/i, "").trim();
  const roleOnly = /^(?:le|la)\s+(?:président(?:e)?|rapporteur(?:e)?|ministre)$/i.test(bare);
  const roleAddress = /^(?:le|la|les)\s+(?:ministre|rapporteur|rapporteure|président|présidente|gouvernement|commission|groupe)\b/i.test(bare);
  const boldStart = /^\s*<(?:span|strong)\b[^>]*?(?:font-weight:\s*bold|font-weight:\s*700)/i.test(raw) || /^\s*<strong\b/i.test(raw);
  if (roleAddress && !resolved.dep && !boldStart) return null;
  if (!resolved.dep && !KNOWN_ACTOR_NAMES.has(normalizeName(label)) && !looksLikeSpeakerLabel(label) && !roleOnly && !boldStart) return null;
  return { ...resolved, label, rest: match[2], excluded: resolved.excluded || isExcludedCommissionLabel(label) || (roleAddress && !resolved.dep) };
}

function isCommissionHeader(attrs, text) {
  const className = attrs.match(/class=["']([^"']*)["']/)?.[1] ?? "";
  if (/assnat(?:Sommaire|CRDATE|CRHEURE|CRNUM|CRSESSION|CRPRESIDENT|Header|Footer|TYPEDOC|Stylenomcommission|NOMCOMMISSION|DocumentMap)/.test(className)) return true;
  return /^(?:Membres présents ou excusés|Présidence de|Compte rendu n|Séance de\s|session de\s|Commission des|Commission d['’]|—\s*\d+\s*—)$/i.test(text);
}

function isCommissionStageDirection(raw, text) {
  const startsItalic = /^\s*<(?:span|em)\b[^>]*style=["'][^"']*font-style:\s*italic/i.test(raw);
  return (startsItalic && !/^\(\s*/.test(text)) || (/^\(\s*/.test(text) && /font-style:\s*italic/i.test(raw));
}

function commissionReportTopic(html) {
  const sectionStart = html.search(/<div\b[^>]*class=["'][^"']*assnatSection2/i);
  const section = sectionStart >= 0 ? html.slice(sectionStart) : html;
  for (const match of section.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const raw = match[1];
    const text = stripTags(raw);
    if (!/font-style:\s*italic/i.test(raw) || text.length < 20 || text.startsWith("(")) continue;
    if (/^(?:La séance|Présidence de|Compte rendu|Séance de|Membres présents)/i.test(text)) continue;
    return truncate(text, 180);
  }
  return null;
}

function parseCommissionReport(html, meeting, deputies) {
  const speeches = [];
  const topic = meeting.topic || commissionReportTopic(html) || "Réunion de commission";
  const org = ORGANS.get(meeting.organeRef);
  const location = { type: "commission", nom: organLabel(org) || meeting.organeRef || "Commission", sujet: topic };
  const locationKey = JSON.stringify([location.type, location.nom, location.sujet]);
  let current = null;
  let group = null;
  const closeGroup = () => {
    if (group) speeches.push(group);
    group = null;
  };

  for (const match of html.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    const attrs = match[1];
    const raw = match[2];
    let text = stripTags(raw);
    if (!text) continue;
    if (isCommissionHeader(attrs, text)) {
      closeGroup();
      current = null;
      continue;
    }
    const label = parseSpeakerLabel(text, raw, deputies);
    if (label) {
      closeGroup();
      current = label;
      text = label.rest;
      if (!text) continue;
    }
    if (!current) continue;
    if (isCommissionStageDirection(raw, text)) {
      closeGroup();
      current = null;
      continue;
    }
    if (current.excluded || !current.dep || current.dep.excludeFromRanking || current.dep.commissionPresident) continue;
    const words = countWords(text);
    if (words < 5) {
      closeGroup();
      continue;
    }
    if (group && group.dep === current.dep && group.locationKey === locationKey) {
      group.words += words;
    } else {
      closeGroup();
      group = {
        dep: current.dep,
        words,
        theme: themeForTitle(topic),
        title: topic,
        date: meeting.date,
        location,
        locationKey,
      };
    }
  }
  closeGroup();
  return speeches;
}

async function countCommissionInterventions(deputies, meta) {
  const meetings = await readCommissionMeetings();
  console.log(`[commissions] ${meetings.length} comptes rendus à examiner`);
  const cached = await cacheCommissionReports(meetings);
  let index = 0;
  for (const meeting of cached.meetings) {
    index += 1;
    const file = path.join(COMMISSION_CACHE, `${meeting.ref}.html`);
    const html = await readFile(file, "utf8");
    const speeches = parseCommissionReport(html, meeting, deputies);
    meta.reunionsCommissionAnalysees += 1;
    if (speeches.length > 0) meta.comptesRendusCommissionAvecDiscours += 1;
    else meta.comptesRendusCommissionSansDiscours += 1;
    for (const speech of speeches) recordSpeech(speech.dep, speech, meta);
    if (index % 500 === 0) console.log(`[commissions] ${index}/${cached.meetings.length} examinés`);
  }
  meta.comptesRendusCommissionIndisponibles = cached.failed;
  console.log(`[commissions] ${meta.interventionsCommission} prises de parole comptées`);
}

function monthlySeries(monthly) {
  const keys = [...monthly.keys()].sort();
  const series = [];
  if (keys.length === 0) return series;
  let cursor = keys[0];
  const last = keys.at(-1);
  while (cursor <= last) {
    series.push({ debut: `${cursor}-01`, fin: monthEnd(cursor), total: monthly.get(cursor) ?? 0 });
    cursor = nextMonth(cursor);
  }
  return series;
}

function topLocations(dep) {
  return Object.values(dep.locations)
    .sort((a, b) => b.total - a.total || a.nom.localeCompare(b.nom, "fr") || String(a.sujet).localeCompare(String(b.sujet), "fr"))
    .slice(0, 8)
    .map((location) => ({ ...location }));
}

async function main() {
  const deputies = await loadDeputies();
  console.log(`[députés] ${deputies.size} députés en exercice (17e législature)`);
  const meta = newMeta();
  await countPlenaryInterventions(deputies, meta);
  await countCommissionInterventions(deputies, meta);
  console.log(`[interventions] ${meta.interventionsTotal} prises de parole comptées`);

  const months = monthlySeries(meta.monthly);
  const recentMonths = months.slice(-8).map((month) => month.debut.slice(0, 7));
  const list = [...deputies.values()]
    .filter((dep) => !dep.excludeFromRanking && (dep.interventions > 0 || dep.commissions.length > 0))
    .map((dep) => {
      const locations = topLocations(dep);
      return {
        id: dep.id,
        civ: dep.civ,
        nom: dep.nom,
        departement: dep.departement,
        circonscription: dep.circonscription,
        groupe: dep.groupe,
        groupeAbrev: dep.groupeAbrev,
        role: dep.role,
        commissions: dep.commissions,
        interventions: dep.interventions,
        interventionsPleniere: dep.interventionsPleniere,
        interventionsCommission: dep.interventionsCommission,
        mots: dep.mots,
        themes: dep.themes,
        topPoints: Object.entries(dep.pointTitles).sort((a, b) => b[1] - a[1]).slice(0, 5),
        commissionsParlees: dep.commissionsParlees,
        localisations: locations,
        lieuPrincipal: locations[0] ?? null,
        moisRecents: recentMonths.map((month) => dep.monthly[month] ?? 0),
      };
    })
    .sort((a, b) => b.interventions - a.interventions);

  const themeTotals = {};
  for (const dep of list) for (const [theme, total] of Object.entries(dep.themes)) themeTotals[theme] = (themeTotals[theme] ?? 0) + total;

  const out = {
    generatedAt: new Date().toISOString(),
    source: {
      nom: "Assemblée nationale — données ouvertes (comptes rendus de séance et de commission, Agenda, AMO10)",
      urls: [SOURCES.debats.url, SOURCES.agenda.url, SOURCES.acteurs.url],
    },
    legislature: 17,
    couverture: {
      seancesAnalysees: meta.seances,
      datePremiereSeance: meta.dateMinSeance,
      dateDerniereSeance: meta.dateMaxSeance,
      reunionsCommissionAnalysees: meta.reunionsCommissionAnalysees,
      comptesRendusCommissionAvecDiscours: meta.comptesRendusCommissionAvecDiscours,
      comptesRendusCommissionSansDiscours: meta.comptesRendusCommissionSansDiscours,
      comptesRendusCommissionIndisponibles: meta.comptesRendusCommissionIndisponibles,
      interventionsComptees: meta.interventionsTotal,
      interventionsPleniere: meta.interventionsPleniere,
      interventionsCommission: meta.interventionsCommission,
      paragraphesQuestionsGouvernementExclus: meta.paragraphesQuestionsGouvernementExclus,
    },
    methodologie: {
      unite: "prise de parole = ensemble de paragraphes consécutifs attribués au même député dans un même point ou une même réunion (minimum 5 mots)",
      exclusions: [
        "didascalies et indications de séance",
        "ouvertures et clôtures de séance sans débat",
        "orateurs non députés (ministres, fonctionnaires et invités)",
        "interventions étiquetées rapporteur ou président de commission, et mandats de président de commission actif dans l'AMO10",
        "séquences de questions au gouvernement (codes QG, QOSD et QPM), réponses comprises",
        "toutes les interventions de Yaël Braun-Pivet, présidente de l'Assemblée nationale",
      ],
      limites: [
        "les interventions des autres président(e)s de séance (député[e]s) sont comptées",
        "les comptes rendus de commission sans compte rendu écrit de débat ne permettent pas de compter les prises de parole",
        "le lieu principal est déduit des interventions comptées, pas de la seule appartenance à une commission",
        "le dernier mois calendaire peut être incomplet",
        "le thème est déduit du point de l'ordre du jour ou de l'objet de la réunion, pas du contenu du discours",
      ],
    },
    themes: Object.entries(themeTotals).sort((a, b) => b[1] - a[1]),
    mois: months,
    deputes: list,
  };

  await mkdir("data", { recursive: true });
  await writeFile("data/parlementoscope.json", JSON.stringify(out, null, 1));
  console.log(`[écrit] data/parlementoscope.json (${list.length} députés)`);

  await rm(path.join(CACHE, "debats"), { recursive: true, force: true });
  await rm(path.join(CACHE, "acteurs"), { recursive: true, force: true });
  await rm(path.join(CACHE, "agenda"), { recursive: true, force: true });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
