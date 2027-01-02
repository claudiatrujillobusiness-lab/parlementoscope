"use client";

import { useEffect, useMemo, useState } from "react";
import {
  commissions,
  commissionsParolees,
  deputies,
  latestMonth,
  meta,
  monthLabel,
  topics,
} from "@/lib/data";
import { metaRapporteurs, rapporteurs } from "@/lib/rapporteurs";

const PER_PAGE = 15;

const GROUP_STYLES: Record<string, { bg: string; ink: string }> = {
  "EPR": { bg: "#fdf1df", ink: "#b45309" },
  "LFI-NFP": { bg: "#fdeaea", ink: "#b91c1c" },
  "DEM": { bg: "#fdeee2", ink: "#c2410c" },
  "HOR": { bg: "#e0f2f8", ink: "#0e7490" },
  "RN": { bg: "#e5eaf9", ink: "#1e3a8a" },
  "DR": { bg: "#e3ebfc", ink: "#1d4ed8" },
  "ECOS": { bg: "#e3f4e8", ink: "#15803d" },
  "LIOT": { bg: "#f0e9fc", ink: "#6d28d9" },
  "GDR": { bg: "#fbe7ec", ink: "#881337" },
  "SOC": { bg: "#fce7f1", ink: "#be185d" },
  "UDR": { bg: "#dff2f0", ink: "#0f766e" },
  "NI": { bg: "#eef0f3", ink: "#4b5563" },
};

function normalizeSearch(value: string) {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export default function Home() {
  const [topic, setTopic] = useState(topics[0]);
  const [commission, setCommission] = useState(commissions[0]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const [rankTopic, setRankTopic] = useState(topics[1] ?? topics[0]);
  const [rankCommission, setRankCommission] = useState(commissionsParolees[0]);
  const [rapporteurPage, setRapporteurPage] = useState(1);

  const filtered = useMemo(() => deputies
    .filter(d => topic === topics[0] || d.topics.includes(topic))
    .filter(d => commission === commissions[0] || d.commissionNames.includes(commission))
    .filter(d => `${d.name} ${d.group} ${d.department}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (sort === "desc" ? 1 : -1) * (metric(b) - metric(a))),
    [topic, commission, query, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  useEffect(() => { setPage(1); }, [topic, commission, query, sort]);

  const topByTopic = useMemo(() => deputies
    .map(d => ({ d, n: rankTopic === topics[0] ? d.total : (d.themeCounts[rankTopic] ?? 0) }))
    .filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 10),
    [rankTopic]);

  const topByCommission = useMemo(() => deputies
    .map(d => ({ d, n: rankCommission === commissionsParolees[0] ? d.total : (d.commissionsParlees[rankCommission] ?? 0) }))
    .filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 10),
    [rankCommission]);

  const [rapporteurQuery, setRapporteurQuery] = useState("");
  const filteredRapporteurs = useMemo(() => {
    const search = normalizeSearch(rapporteurQuery);
    return rapporteurs
      .map((d, index) => ({ ...d, rank: index + 1 }))
      .filter(d => [d.name, d.group, d.department].some(value => normalizeSearch(value).includes(search)));
  }, [rapporteurQuery]);
  const rapporteurPageCount = Math.max(1, Math.ceil(filteredRapporteurs.length / PER_PAGE));
  const safeRapporteurPage = Math.min(rapporteurPage, rapporteurPageCount);
  const visibleRapporteurs = filteredRapporteurs.slice((safeRapporteurPage - 1) * PER_PAGE, safeRapporteurPage * PER_PAGE);

  return <main className="shell">
    <header className="topbar">
      <a className="brand" href="/">PARLEMENTOSCOPE</a>
      <span className="legislature">17e LÉGISLATURE · SÉANCES PUBLIQUES ET COMMISSIONS</span>
    </header>

    <section className="hero">
      <p className="eyebrow">OBSERVATOIRE CITOYEN</p>
      <h1>Qui fait vivre le débat parlementaire&nbsp;?</h1>
      <p className="intro">Classement des députés de l'Assemblée nationale selon leurs prises de parole en séance publique et en commission, depuis l'ouverture de la 17e législature. Filtrez par thématique ou par commission permanente.</p>
      <div className="notice"><strong>Données réelles :</strong> {meta.couverture.seancesAnalysees} séances publiques et {meta.couverture.reunionsCommissionAnalysees.toLocaleString("fr-FR")} comptes rendus de commission examinés ({meta.couverture.interventionsComptees.toLocaleString("fr-FR")} prises de parole), sources officielles de l'Assemblée nationale. Mise à jour du générateur&nbsp;: {meta.generatedAt.slice(0, 10)}.{meta.couverture.comptesRendusCommissionIndisponibles > 0 && <> {meta.couverture.comptesRendusCommissionIndisponibles.toLocaleString("fr-FR")} comptes rendus de commission indisponibles ne sont pas comptés.</>}</div>
    </section>

    <section className="panel">
      <div className="filters">
        <label>Thématique
          <select value={topic} onChange={e => setTopic(e.target.value)}>{topics.map(x => <option key={x}>{x}</option>)}</select>
        </label>
        <label>Commission (appartenance)
          <select value={commission} onChange={e => setCommission(e.target.value)}>{commissions.map(x => <option key={x}>{x}</option>)}</select>
        </label>
        <label className="search">Rechercher un député
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nom, groupe ou département…" />
        </label>
      </div>

      <div className="table-head">
        <p className="eyebrow">CLASSEMENT DES PRISES DE PAROLE</p>
        <button className="sort" onClick={() => setSort(sort === "desc" ? "asc" : "desc")}>Trier : {sort === "desc" ? "plus actif" : "moins actif"} ↕</button>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Rang</th><th>Député</th><th>Groupe</th><th>Prises de parole</th><th>Lieu principal</th><th>Dernier mois</th></tr></thead>
          <tbody>{visible.map((d, i) => {
            const current = d.recent.at(-1) ?? 0;
            const before = d.recent.at(-2) ?? 0;
            const delta = current - before;
            return <tr key={d.id}>
              <td className="rank">{(safePage - 1) * PER_PAGE + i + 1}</td>
              <td>
                <strong>{d.name}</strong>
                {d.role && <small className="role">{d.role}</small>}
              </td>
              <td>
                <GroupPill group={d.group} />
                <small>{d.department}</small>
              </td>
              <td className="number">{metric(d).toLocaleString("fr-FR")}</td>
              <td className="location-cell">
                {d.lieuPrincipal ? <>
                  <strong>{d.lieuPrincipal.nom}</strong>
                  {d.lieuPrincipal.sujet && <small>{d.lieuPrincipal.sujet}</small>}
                  <small className="location-type">{d.lieuPrincipal.type === "commission" ? "Commission" : "Séance publique"} · {d.lieuPrincipal.total.toLocaleString("fr-FR")} interventions</small>
                </> : <span>—</span>}
              </td>
              <td>
                <div className="month-cell">
                  <span className="month-num">{current.toLocaleString("fr-FR")}</span>
                  <DeltaChip delta={delta} compact />
                </div>
              </td>
            </tr>;
          })}
          {visible.length === 0 && <tr><td colSpan={6} className="empty">Aucun résultat avec ces filtres.</td></tr>}</tbody>
        </table>
      </div>

      <nav className="pager" aria-label="Navigation entre les pages">
        <button className="pager-btn" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>← Précédent</button>
        <span className="pager-info">{filtered.length === 0 ? "—" : <>Députés {(safePage - 1) * PER_PAGE + 1}–{Math.min(safePage * PER_PAGE, filtered.length)} sur {filtered.length.toLocaleString("fr-FR")}</>}</span>
        <button className="pager-btn" disabled={safePage >= pageCount} onClick={() => setPage(safePage + 1)}>Suivant →</button>
      </nav>
      <p className="footnote">« Dernier mois » compte les prises de parole du dernier mois calendaire couvert ({latestMonth ? monthLabel(latestMonth.debut) : "—"}), avec l'évolution par rapport au mois précédent ; ce mois peut être incomplet. « Lieu principal » indique la séance publique ou la commission où le député a le plus pris la parole, avec le sujet associé, et non sa seule appartenance à une commission. Les séquences de questions au gouvernement sont exclues. Unité de comptage : un ensemble de paragraphes consécutifs attribués au même député dans un même point ou une même réunion (minimum 5 mots), hors didascalies. Détail dans <code>scripts/build-data.mjs</code>.</p>
    </section>

    <section className="top10">
      <section className="panel">
        <p className="eyebrow">10 PREMIERS · PAR THÉMATIQUE</p>
        <label className="rank-select">Thématique
          <select value={rankTopic} onChange={e => setRankTopic(e.target.value)}>{topics.map(x => <option key={x}>{x}</option>)}</select>
        </label>
        <div className="table-wrap mini">
          <table>
            <thead><tr><th>Rang</th><th>Député</th><th>Prises de parole</th></tr></thead>
            <tbody>{topByTopic.map(({ d, n }, i) => <tr key={d.id}>
              <td className="rank">{i + 1}</td>
              <td><strong>{d.name}</strong> <GroupPill group={d.group} /></td>
              <td className="number">{n.toLocaleString("fr-FR")}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <p className="eyebrow">10 PREMIERS · PAR COMMISSION</p>
        <label className="rank-select">Commission
          <select value={rankCommission} onChange={e => setRankCommission(e.target.value)}>{commissionsParolees.map(x => <option key={x}>{x}</option>)}</select>
        </label>
        <div className="table-wrap mini">
          <table>
            <thead><tr><th>Rang</th><th>Député</th><th>Prises de parole</th></tr></thead>
            <tbody>{topByCommission.map(({ d, n }, i) => <tr key={d.id}>
              <td className="rank">{i + 1}</td>
              <td><strong>{d.name}</strong> <GroupPill group={d.group} /></td>
              <td className="number">{n.toLocaleString("fr-FR")}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </section>

    <section className="panel rapporteurs-panel">
      <div className="table-head">
        <div>
          <p className="eyebrow">CLASSEMENT DES RAPPORTEURS</p>
          <h2>Lois et projets de loi</h2>
        </div>
      </div>
      <p className="rapporteurs-intro">Députés en exercice de la 17e législature classés selon le nombre de dossiers de lois et projets de loi pour lesquels ils ont été nommés rapporteur officiel. La présidente de l'Assemblée nationale est exclue de ce classement.</p>
      <div className="filters">
        <label>Rechercher un rapporteur
          <input type="search" value={rapporteurQuery} placeholder="Nom, groupe ou département…"
            onChange={e => { setRapporteurQuery(e.target.value); setRapporteurPage(1); }} />
        </label>
      </div>
      {filteredRapporteurs.length === 0 ? <p role="status">Aucun rapporteur trouvé.</p> : <>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Rang général</th><th>Député</th><th>Groupe</th><th>Dossiers de loi</th></tr></thead>
          <tbody>{visibleRapporteurs.map(d => <tr key={d.id}>
            <td className="rank">{d.rank}</td>
            <td><strong>{d.name}</strong><small>{d.department}</small></td>
            <td><GroupPill group={d.group} /></td>
            <td className="number">{d.total.toLocaleString("fr-FR")}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <nav className="pager" aria-label="Pages des rapporteurs">
        <button className="pager-btn" disabled={safeRapporteurPage <= 1} onClick={() => setRapporteurPage(safeRapporteurPage - 1)}>← Précédent</button>
        <span className="pager-info" role="status">Députés {(safeRapporteurPage - 1) * PER_PAGE + 1}–{Math.min(safeRapporteurPage * PER_PAGE, filteredRapporteurs.length)} sur {filteredRapporteurs.length.toLocaleString("fr-FR")}</span>
        <button className="pager-btn" disabled={safeRapporteurPage >= rapporteurPageCount} onClick={() => setRapporteurPage(safeRapporteurPage + 1)}>Suivant →</button>
      </nav>
      </>}
      <p className="footnote">Un dossier est compté une fois par député, même en cas de nominations multiples. Seules les nominations avec le type « rapporteur » sont retenues ; les rapporteurs pour avis, spéciaux et généraux sont exclus. Les résolutions, missions d'information et commissions d'enquête ne sont pas incluses. Yaël Braun-Pivet, présidente de l'Assemblée nationale, est exclue des classements des prises de parole et des rapporteurs. {metaRapporteurs.couverture.deputesClasses.toLocaleString("fr-FR")} députés classés à partir de {metaRapporteurs.couverture.dossiersLegislatifsAnalyses.toLocaleString("fr-FR")} dossiers législatifs examinés. Méthodologie détaillée dans <code>scripts/build-rapporteurs.mjs</code>.</p>
    </section>

    <section className="method">
      <div><p className="eyebrow">TRANSPARENCE</p><h2>Une méthode vérifiable, pas une note opaque.</h2></div>
      <p>Les données proviennent des comptes rendus de séance publique et de commission, de l'agenda officiel et des dossiers législatifs de l'Assemblée nationale (17e législature). Pour les prises de parole, les orateurs non députés (ministres, fonctionnaires et invités) ne sont pas comptés, ainsi que les interventions étiquetées « rapporteur » ou « président de commission ». Les séquences de questions au gouvernement (QG, QOSD et QPM), réponses comprises, sont exclues. Yaël Braun-Pivet, présidente de l'Assemblée nationale, est exclue des classements des prises de parole et des rapporteurs, en raison de sa fonction institutionnelle. Le classement mensuel compare le dernier mois calendaire couvert au mois précédent. Le lieu principal repose sur les interventions effectivement comptées, et non sur la seule appartenance à une commission. Pour le classement des rapporteurs, chaque dossier est compté une fois par député, uniquement pour les nominations avec le type « rapporteur » ; les autres rôles sont exclus. Les limites de la méthode sont documentées et les scripts de génération sont réexécutables publiquement via <code>node scripts/build-data.mjs</code> et <code>node scripts/build-rapporteurs.mjs</code>.</p>
    </section>

    <footer><span>PARLEMENTOSCOPE</span><span>Données officielles · Assemblée nationale · Séances, commissions et dossiers législatifs</span></footer>
  </main>;
}

function metric(d: (typeof deputies)[number]) {
  return d.total;
}

function DeltaChip({ delta, compact, label }: { delta: number; compact?: boolean; label?: string }) {
  const dir = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  return <span className={`chip ${dir}${compact ? " compact" : ""}`} title={label}>
    <TrendArrow dir={dir} />
    {Math.abs(delta).toLocaleString("fr-FR")}
    {!compact && <small> {label}</small>}
  </span>;
}

function GroupPill({ group }: { group: string }) {
  const g = GROUP_STYLES[group] ?? { bg: "#eef0f3", ink: "#4b5563" };
  return <span className="pill" style={{ background: g.bg, color: g.ink }} title={group}>
    <i style={{ background: g.ink }} />{group}
  </span>;
}

function TrendArrow({ dir }: { dir: "up" | "down" | "flat" }) {
  if (dir === "flat") {
    return <svg className="trend" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M1.5 6h9" />
    </svg>;
  }
  const up = dir === "up";
  return <svg className="trend" viewBox="0 0 12 12" aria-hidden="true">
    <path d={up ? "M1.5 10.5 L4.8 6.6 L6.8 8.4 L9.6 5" : "M1.5 1.5 L4.8 5.4 L6.8 3.6 L9.6 7"} />
    <path className="head" d={up ? "M6.6 1.8 H10.6 V5.8 Z" : "M6.6 10.2 H10.6 V6.2 Z"} />
  </svg>;
}
