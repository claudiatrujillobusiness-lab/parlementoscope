import raw from "@/data/parlementoscope.json";
import { idsExclusDesClassements } from "@/lib/roles";

type RawDeputy = {
  id: string;
  civ: string;
  nom: string;
  departement: string | null;
  circonscription: string | null;
  groupe: string | null;
  groupeAbrev: string | null;
  role: string | null;
  commissions: string[];
  interventions: number;
  themes: Record<string, number>;
  semainesRecentes: number[];
};

const data = raw as unknown as {
  generatedAt: string;
  legislature: number;
  couverture: {
    seancesAnalysees: number;
    datePremiereSeance: string;
    dateDerniereSeance: string;
    interventionsComptees: number;
  };
  themes: [string, number][];
  semaines: { debut: string; fin: string; total: number }[];
  deputes: RawDeputy[];
};

export type Deputy = {
  id: string;
  name: string;
  group: string;
  department: string;
  role: string | null;
  total: number;
  topics: string[];
  themeCounts: Record<string, number>;
  commissionNames: string[];
  recent: number[];
};

export const meta = {
  generatedAt: data.generatedAt,
  legislature: data.legislature,
  couverture: data.couverture,
};

export const deputies: Deputy[] = data.deputes.filter((d) => !idsExclusDesClassements.has(d.id)).map((d) => ({
  id: d.id,
  name: d.nom,
  group: d.groupeAbrev ?? d.groupe ?? "Sans groupe",
  department: d.departement ?? "Non renseigné",
  role: d.role,
  total: d.interventions,
  topics: Object.entries(d.themes)
    .filter(([t, n]) => n > 0 && t !== "Autres" && t !== "Procédure de séance")
    .map(([t]) => t),
  themeCounts: d.themes,
  commissionNames: d.commissions,
  recent: d.semainesRecentes,
}));

const themeNames = data.themes.map(([t]) => t).filter((t) => t !== "Autres");
export const topics = ["Toutes les thématiques", ...themeNames];

const commissionNames = [...new Set(deputies.flatMap((d) => d.commissionNames))].sort((a, b) =>
  a.localeCompare(b, "fr")
);
export const commissions = ["Toutes les commissions", ...commissionNames];

/** Série hebdomadaire complète (trous = semaines sans séance). */
export const weeks: { debut: string; fin: string; total: number }[] = data.semaines;

/** 12 dernières semaines, pour le graphique. */
export const recentWeeks = weeks.slice(-12);

/** Dernière semaine avec des données + comparaison semaine précédente. */
export const latestWeek = (() => {
  const last = weeks.at(-1);
  const prev = weeks.at(-2);
  if (!last) return null;
  return {
    debut: last.debut,
    fin: last.fin,
    total: last.total,
    previous: prev?.total ?? 0,
    delta: last.total - (prev?.total ?? 0),
  };
})();

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function shortDate(iso: string) {
  const [, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
}
