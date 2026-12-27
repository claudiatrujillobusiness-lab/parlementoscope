import roles from "@/data/roles.json";

export const idsExclusDesClassements = new Set(
  Object.entries(roles)
    .filter(([, role]) => role.excludeFromRanking === true)
    .map(([id]) => id),
);
