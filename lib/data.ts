import raw from "@/data/parlementoscope.json";
import { idsExclusDesClassements } from "@/lib/roles";

type Location = {
  type: "pleniere" | "commission";
  nom: string;
  sujet: string | null;
  total: number;
};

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
  interventionsPleniere: number;
  interventionsCommission: number;
  themes: Record<string, number>;
  commissionsParlees: Record<string, number>;
  localisations: Location[];
  lieuPrincipal: Location | null;
  moisRecents: number[];
};

const data = raw as unknown as {
  generatedAt: string;
  legislature: number;
  couverture: {
    seancesAnalysees: number;
    datePremiereSeance: string;
    dateDerniereSeance: string;
    reunionsCommissionAnalysees: number;
    comptesRendusCommissionAvecDiscours: number;
    comptesRendusCommissionSansDiscours: number;
    comptesRendusCommissionIndisponibles: number;
    interventionsComptees: number;
    interventionsPleniere: number;
    interventionsCommission: number;
    paragraphesQuestionsGouvernementExclus: number;
  };
  themes: [string, number][];
  mois: { debut: string; fin: string; total: number }[];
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
  commissionsParlees: Record<string, number>;
  lieuPrincipal: Location | null;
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
    .filter(([theme, count]) => count > 0 && theme !== "Autres" && theme !== "Procédure de séance")
    .map(([theme]) => theme),
  themeCounts: d.themes,
  commissionNames: d.commissions,
  commissionsParlees: d.commissionsParlees,
  lieuPrincipal: d.lieuPrincipal,
  recent: d.moisRecents,
}));

const themeNames = data.themes.map(([theme]) => theme).filter((theme) => theme !== "Autres");
export const topics = ["Toutes les thématiques", ...themeNames];

const commissionNames = [...new Set(deputies.flatMap((d) => d.commissionNames))].sort((a, b) =>
  a.localeCompare(b, "fr")
);
export const commissions = ["Toutes les commissions", ...commissionNames];

const commissionSpeechNames = [...new Set(deputies.flatMap((d) => Object.keys(d.commissionsParlees)))].sort((a, b) =>
  a.localeCompare(b, "fr")
);
export const commissionsParolees = ["Toutes les commissions", ...commissionSpeechNames];

export const months: { debut: string; fin: string; total: number }[] = data.mois;

export const recentMonths = months.slice(-12);

export const latestMonth = (() => {
  const last = months.at(-1);
  const previous = months.at(-2);
  if (!last) return null;
  return {
    debut: last.debut,
    fin: last.fin,
    total: last.total,
    previous: previous?.total ?? 0,
    delta: last.total - (previous?.total ?? 0),
  };
})();

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function monthLabel(iso: string) {
  const [year, month] = iso.split("-");
  return `${MONTHS[Number(month) - 1]} ${year}`;
}
