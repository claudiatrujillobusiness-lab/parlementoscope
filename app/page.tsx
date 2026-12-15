"use client";

import { useEffect, useMemo, useState } from "react";
import {
  commissions,
  deputies,
  latestWeek,
  meta,
  periodLabel,
  recentWeeks,
  shortDate,
  topics,
} from "@/lib/data";

const PER_PAGE = 15;

export default function Home() {
  const [topic, setTopic] = useState(topics[0]);
  const [commission, setCommission] = useState(commissions[0]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);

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

  const maxWeek = Math.max(...recentWeeks.map(w => w.total), 1);

  return <main className="shell">
    <header className="topbar">
      <a className="brand" href="/">PARLEMENTOSCOPE</a>
      <span className="legislature">17e LÉGISLATURE · SÉANCES PUBLIQUES · {periodLabel}</span>
    </header>

    <section className="hero">
      <p className="eyebrow">OBSERVATOIRE CITOYEN</p>
      <h1>Qui fait vivre le débat parlementaire&nbsp;?</h1>
      <p className="intro">Classement des députés de l'Assemblée nationale selon leurs prises de parole en séance publique, depuis l'ouverture de la 17e législature. Filtrez par thématique ou par commission permanente.</p>
      <div className="notice"><strong>Données réelles :</strong> {meta.couverture.seancesAnalysees} séances publiques analysées ({meta.couverture.interventionsComptees.toLocaleString("fr-FR")} prises de parole), source comptes rendus officiels de l'Assemblée nationale. Mise à jour du générateur&nbsp;: {meta.generatedAt.slice(0, 10)}.</div>
    </section>

    {latestWeek && <section className="panel weekly">
      <div className="weekly-head">
        <div>
          <p className="eyebrow">RYTHME HEBDOMADAIRE</p>
          <h2>Semaine du {shortDate(latestWeek.debut)} au {shortDate(latestWeek.fin)}&nbsp;: {latestWeek.total.toLocaleString("fr-FR")} prises de parole</h2>
        </div>
        <DeltaChip delta={latestWeek.delta} label="vs semaine précédente" />
      </div>
      <div className="bars" role="img" aria-label="Prises de parole par semaine sur les 12 dernières semaines">
        {recentWeeks.map(w => (
          <div className="bar-col" key={w.debut} title={`${shortDate(w.debut)} → ${shortDate(w.fin)} : ${w.total.toLocaleString("fr-FR")} prises de parole`}>
            <span className="bar-value">{w.total > 0 ? w.total.toLocaleString("fr-FR") : ""}</span>
            <div className="bar" style={{ height: `${Math.max(4, Math.round(100 * w.total / maxWeek))}%` }} data-last={w === recentWeeks.at(-1) ? "" : undefined} />
            <span className="bar-label">{shortDate(w.debut)}</span>
          </div>
        ))}
      </div>
    </section>}

    <section className="panel">
      <div className="filters">
        <label>Thématique
          <select value={topic} onChange={e => setTopic(e.target.value)}>{topics.map(x => <option key={x}>{x}</option>)}</select>
        </label>
        <label>Commission
          <select value={commission} onChange={e => setCommission(e.target.value)}>{commissions.map(x => <option key={x}>{x}</option>)}</select>
        </label>
        <label className="search">Rechercher un député
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nom, groupe ou département…" />
        </label>
      </div>

      <div className="table-head">
        <div><p className="eyebrow">CLASSEMENT DES PRISES DE PAROLE</p><h2>{filtered.length} député{filtered.length > 1 ? "s" : ""} — page {safePage} sur {pageCount}</h2></div>
        <button className="sort" onClick={() => setSort(sort === "desc" ? "asc" : "desc")}>Trier : {sort === "desc" ? "plus actif" : "moins actif"} ↕</button>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Rang</th><th>Député</th><th>Groupe / territoire</th><th>Prises de parole</th><th>Cette semaine</th></tr></thead>
          <tbody>{visible.map((d, i) => {
            const current = d.recent.at(-1) ?? 0;
            const before = d.recent.at(-2) ?? 0;
            const delta = current - before;
            const maxRecent = Math.max(...d.recent, 1);
            return <tr key={d.id}>
              <td className="rank">{(safePage - 1) * PER_PAGE + i + 1}</td>
              <td>
                <strong>{d.name}</strong>
                {d.role && <small className="role">{d.role}</small>}
                {!d.role && <small>{d.commissionNames[0] ?? "—"}</small>}
              </td>
              <td>{d.group}<small>{d.department}</small></td>
              <td className="number">{metric(d).toLocaleString("fr-FR")}</td>
              <td>
                <div className="week-cell">
                  <span className="week-num">{current.toLocaleString("fr-FR")}</span>
                  <DeltaChip delta={delta} compact />
                  <span className="spark" aria-hidden="true">
                    {d.recent.map((n, k) => <i key={k} style={{ height: `${Math.max(8, Math.round(100 * n / maxRecent))}%` }} data-last={k === d.recent.length - 1 ? "" : undefined} />)}
                  </span>
                </div>
              </td>
            </tr>;
          })}
          {visible.length === 0 && <tr><td colSpan={5} className="empty">Aucun résultat avec ces filtres.</td></tr>}</tbody>
        </table>
      </div>

      <nav className="pager" aria-label="Pagination">
        <button className="pager-btn" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>← Précédent</button>
        <span className="pager-info">{filtered.length === 0 ? "—" : <>Députés {(safePage - 1) * PER_PAGE + 1}–{Math.min(safePage * PER_PAGE, filtered.length)} sur {filtered.length.toLocaleString("fr-FR")}</>}</span>
        <button className="pager-btn" disabled={safePage >= pageCount} onClick={() => setPage(safePage + 1)}>Suivant →</button>
      </nav>
      <p className="footnote">« Cette semaine » compte les prises de parole de la dernière semaine couverte par les comptes rendus ({latestWeek ? `${shortDate(latestWeek.debut)} → ${shortDate(latestWeek.fin)}` : "—"}), avec l'évolution par rapport à la semaine précédente. Unité de comptage : une prise de parole = un ensemble de paragraphes consécutifs attribués au même député dans un même point de l'ordre du jour (minimum 5 mots), hors didascalies. Détail dans <code>scripts/build-data.mjs</code>.</p>
    </section>

    <section className="method">
      <div><p className="eyebrow">TRANSPARENCE</p><h2>Une méthode vérifiable, pas une note opaque.</h2></div>
      <p>Les données proviennent exclusivement des comptes rendus de séance publiques de l'Assemblée nationale (17e législature). Les orateurs non députés (ministres, rapporteurs extérieurs) ne sont pas comptés. Les limites de la méthode — notamment le statut des interventions du ou de la président(e) de séance — sont documentées et le pipeline est réexécutable publiquement via <code>node scripts/build-data.mjs</code>.</p>
    </section>

    <footer><span>PARLEMENTOSCOPE</span><span>Données réelles · Assemblée nationale · Comptes rendus publics</span></footer>
  </main>;
}

function metric(d: (typeof deputies)[number]) {
  return d.total;
}

function DeltaChip({ delta, compact, label }: { delta: number; compact?: boolean; label?: string }) {
  const cls = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "=";
  return <span className={`chip ${cls}${compact ? " compact" : ""}`} title={label}>
    {sign}{Math.abs(delta).toLocaleString("fr-FR")}
    {!compact && <small> {label}</small>}
  </span>;
}
