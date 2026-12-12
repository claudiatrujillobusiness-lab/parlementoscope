"use client";

import { useMemo, useState } from "react";
import { commissions, deputies, topics } from "@/lib/data";

type Activity = "total" | "plenary" | "commissions";

export default function Home() {
  const [activity, setActivity] = useState<Activity>("total");
  const [topic, setTopic] = useState(topics[0]);
  const [commission, setCommission] = useState(commissions[0]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"desc" | "asc">("desc");

  const filtered = useMemo(() => deputies
    .filter(d => topic === topics[0] || d.topics.includes(topic))
    .filter(d => commission === commissions[0] || d.commissionNames.includes(commission))
    .filter(d => `${d.name} ${d.group} ${d.department}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (sort === "desc" ? 1 : -1) * (metric(b, activity) - metric(a, activity))),
    [activity, topic, commission, query, sort]);

  return <main className="shell">
    <header className="topbar">
      <a className="brand" href="/">PARLEMENTOSCOPE</a>
      <span className="legislature">17e LÉGISLATURE · 2024–2027</span>
    </header>

    <section className="hero">
      <p className="eyebrow">OBSERVATOIRE CITOYEN</p>
      <h1>Qui fait vivre le débat parlementaire&nbsp;?</h1>
      <p className="intro">Explorez l’activité des députés à l’Assemblée nationale, en séance publique et en commission.</p>
      <div className="notice"><strong>Prototype de démonstration :</strong> les noms et chiffres affichés sont fictifs. Aucun classement réel n’est présenté.</div>
    </section>

    <section className="panel">
      <div className="tabs" role="tablist" aria-label="Périmètre d'activité">
        <button className={activity === "total" ? "active" : ""} onClick={() => setActivity("total")}>Activité totale</button>
        <button className={activity === "plenary" ? "active" : ""} onClick={() => setActivity("plenary")}>Séance publique</button>
        <button className={activity === "commissions" ? "active" : ""} onClick={() => setActivity("commissions")}>Commissions</button>
      </div>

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
        <div><p className="eyebrow">CLASSEMENT INDICATIF</p><h2>{filtered.length} député{filtered.length > 1 ? "s" : ""} affiché{filtered.length > 1 ? "s" : ""}</h2></div>
        <button className="sort" onClick={() => setSort(sort === "desc" ? "asc" : "desc")}>Trier : {sort === "desc" ? "plus actif" : "moins actif"} ↕</button>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Rang</th><th>Député</th><th>Groupe / territoire</th><th>Interventions</th><th>Prises de parole (mots)</th></tr></thead>
          <tbody>{filtered.map((d, i) => <tr key={d.id}>
            <td className="rank">{i + 1}</td>
            <td><strong>{d.name}</strong><small>Identité fictive</small></td>
            <td>{d.group}<small>{d.department}</small></td>
            <td className="number">{metric(d, activity).toLocaleString("fr-FR")}</td>
            <td className="number">{d.words.toLocaleString("fr-FR")}</td>
          </tr>)}
          {filtered.length === 0 && <tr><td colSpan={5} className="empty">Aucun résultat avec ces filtres.</td></tr>}</tbody>
        </table>
      </div>
      <p className="footnote">Les compteurs sont illustratifs. Le périmètre et les règles de dédoublonnage devront être publiés avant l’intégration des données officielles.</p>
    </section>

    <section className="method">
      <div><p className="eyebrow">TRANSPARENCE</p><h2>Une méthode vérifiable, pas une note opaque.</h2></div>
      <p>Parlementoscope distinguera les interventions en séance et en commission, documentera les sources et expliquera chaque indicateur. Une intervention pourra être associée à plusieurs thématiques.</p>
    </section>

    <footer><span>PARLEMENTOSCOPE</span><span>Prototype · Données fictives · Sources réelles à connecter</span></footer>
  </main>;
}

function metric(d: (typeof deputies)[number], activity: Activity) {
  if (activity === "plenary") return d.plenary;
  if (activity === "commissions") return d.commissions;
  return d.total;
}
