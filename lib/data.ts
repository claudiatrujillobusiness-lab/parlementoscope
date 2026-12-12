export type Deputy = {
  id: number;
  name: string;
  group: string;
  department: string;
  total: number;
  plenary: number;
  commissions: number;
  words: number;
  topics: string[];
  commissionNames: string[];
};

export const topics = ["Toutes les thématiques", "Économie", "Outre-mer", "Éducation", "Environnement", "Santé"];
export const commissions = ["Toutes les commissions", "Finances", "Affaires économiques", "Affaires sociales", "Développement durable"];

export const deputies: Deputy[] = [
  { id: 1, name: "Députée A", group: "Groupe de démonstration", department: "Nord", total: 128, plenary: 78, commissions: 50, words: 18420, topics: ["Économie", "Éducation"], commissionNames: ["Finances", "Affaires économiques"] },
  { id: 2, name: "Député B", group: "Groupe de démonstration", department: "Gironde", total: 112, plenary: 64, commissions: 48, words: 15980, topics: ["Environnement", "Santé"], commissionNames: ["Développement durable", "Affaires sociales"] },
  { id: 3, name: "Députée C", group: "Groupe de démonstration", department: "La Réunion", total: 96, plenary: 71, commissions: 25, words: 14310, topics: ["Outre-mer", "Économie"], commissionNames: ["Affaires économiques"] },
  { id: 4, name: "Député D", group: "Groupe de démonstration", department: "Rhône", total: 83, plenary: 45, commissions: 38, words: 12100, topics: ["Éducation", "Santé"], commissionNames: ["Affaires sociales"] },
  { id: 5, name: "Députée E", group: "Groupe de démonstration", department: "Finistère", total: 69, plenary: 42, commissions: 27, words: 9870, topics: ["Environnement", "Économie"], commissionNames: ["Finances", "Développement durable"] }
];
