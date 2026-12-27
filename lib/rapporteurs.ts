import raw from "@/data/rapporteurs.json";
import { idsExclusDesClassements } from "@/lib/roles";

type RawRapporteur = {
  id: string;
  nom: string;
  groupe: string | null;
  groupeAbrev: string | null;
  departement: string | null;
  dossiersRapporteur: number;
};

export type Rapporteur = {
  id: string;
  name: string;
  group: string;
  department: string;
  total: number;
};

export const rapporteurs: Rapporteur[] = (raw.deputes as RawRapporteur[]).filter((d) => !idsExclusDesClassements.has(d.id)).map((d) => ({
  id: d.id,
  name: d.nom,
  group: d.groupeAbrev ?? d.groupe ?? "Sans groupe",
  department: d.departement ?? "Non renseigné",
  total: d.dossiersRapporteur,
}));

export const metaRapporteurs = {
  dateGeneration: raw.dateGeneration,
  legislature: raw.legislature,
  couverture: raw.couverture,
  methodologie: raw.methodologie,
};
