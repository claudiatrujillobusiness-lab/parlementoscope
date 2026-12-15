import raw from "@/data/parlementoscope.json";

type RawDeputy = {
  id: string;
  civ: string;
  nom: string;
  departement: string | null;
  circonscription: string | null;
  groupe: string | null;
  groupeAbrev: string | null;
  commissions: string[];
  interventions: number;
  mots: number;
  themes: Record<string, number>;
  topPoints: [string, number][];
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
  deputes: RawDeputy[];
};

export type Deputy = {
  id: string;
  name: string;
  group: string;
  department: string;
  total: number;
  words: number;
  topics: string[];
  commissionNames: string[];
};

export const meta = {
  generatedAt: data.generatedAt,
  legislature: data.legislature,
  couverture: data.couverture,
};

export const deputies: Deputy[] = data.deputes.map((d) => ({
  id: d.id,
  name: d.nom,
  group: d.groupeAbrev ?? d.groupe ?? "Sans groupe",
  department: d.departement ?? "Non renseigné",
  total: d.interventions,
  words: d.mots,
  topics: Object.entries(d.themes)
    .filter(([t, n]) => n > 0 && t !== "Autres" && t !== "Procédure de séance")
    .map(([t]) => t),
  commissionNames: d.commissions,
}));

const themeNames = data.themes.map(([t]) => t).filter((t) => t !== "Autres");
export const topics = ["Toutes les thématiques", ...themeNames];

const commissionNames = [...new Set(deputies.flatMap((d) => d.commissionNames))].sort((a, b) =>
  a.localeCompare(b, "fr")
);
export const commissions = ["Toutes les commissions", ...commissionNames];

export const periodLabel = `${data.couverture.datePremiereSeance.slice(0, 10)} → ${data.couverture.dateDerniereSeance.slice(0, 10)}`;
