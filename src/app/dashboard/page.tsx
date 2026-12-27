import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { activities } from "@/lib/db/schema";
import { isMeasure, MEASURES, measuresFor, type Measure } from "@/lib/measures";
import { fmtM } from "@/lib/format";
import { requireLogin } from "@/lib/session";
import { isSport, SPORTS, type Sport } from "@/lib/sports";
import { buckets, isPeriod, label, PERIODS, periodStart, shift, sum, type Outing, type Period, type Totals } from "@/lib/stats";
import { Bars } from "./bars";
import { Hunting } from "./hunting";

export const metadata: Metadata = { title: "Dashboard" };
const sports = Object.keys(SPORTS) as Sport[];
const CURRENT = { semaine: "Cette semaine", mois: "Ce mois-ci", annee: "Cette année", total: "Depuis le début" };
/** Libellés courts, pour tenir à quatre de front sur téléphone. */
const SHORT = { distance: "Distance", denivele: "D+", descente: "D−", duree: "Durée", sorties: "Sorties" };
const SHORT_TILE = { ...SHORT, denivele: "Dénivelé positif", descente: "Dénivelé négatif" };
const cells = (t: Totals, keys: Measure[]) => keys.map((k) => <td key={k} data-l={SHORT[k]}>{k === "sorties" ? t.count : MEASURES[k].format(t[MEASURES[k].key])}</td>);

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  await requireLogin();
  const q = await searchParams;
  const period: Period = isPeriod(q.par) ? q.par : "mois";
  const sport = isSport(q.sport) ? q.sport : null;
  const keys = measuresFor(sport);
  const asked: Measure = isMeasure(q.mesure) ? q.mesure : "distance";
  // En changeant de sport, la montée devient la descente et inversement.
  const measure = keys.includes(asked) ? asked : keys[1];
  const heads = keys.map((k) => <th key={k}>{MEASURES[k].label}</th>);
  const back = Math.min(1000, Math.max(0, Math.trunc(Number(q.recul)) || 0));
  const href = (change: Record<string, string | null>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ par: period, mesure: measure, sport, recul: null, ...change })) if (v) p.set(k, v);
    return `/dashboard?${p}`;
  };

  const rows = await db().select({
    startedAt: activities.startedAt, sport: activities.sport, distanceM: activities.distanceM, ascentM: activities.ascentM, descentM: activities.descentM, durationS: activities.durationS,
  }).from(activities);
  const all: Outing[] = rows.map((r) => ({ ...r, sport: isSport(r.sport) ? r.sport : "autre" }));
  if (!all.length) return <div className="page"><div className="blank"><h1>Dashboard</h1><p className="muted">Aucune sortie pour l'instant : importe-les pour voir tes statistiques.</p><Link className="cta" href="/importer">Importer mes sorties</Link></div></div>;
  const present = sports.filter((s) => all.some((o) => o.sport === s));
  const outings = sport ? all.filter((o) => o.sport === sport) : all;

  let list: ReturnType<typeof buckets> = [], older = false, now = sum(outings);
  if (period !== "total") {
    const current = periodStart(new Date(), period);
    now = buckets(outings, period, current, 1)[0];
    const first = all.reduce((min, o) => (o.startedAt < min ? o.startedAt : min), all[0].startedAt);
    const oldest = periodStart(first, period);
    const years = Number(current.slice(0, 4)) - Number(oldest.slice(0, 4)) + 1;
    const size = period === "annee" ? Math.min(12, Math.max(5, years)) : 12;
    list = buckets(outings, period, shift(current, period, -back * size), size);
    older = list[0].start > oldest;
  }
  const title = period === "total" ? "" : `${MEASURES[measure].label} par ${PERIODS[period].toLowerCase()}${measure === "sorties" ? "" : ` (${MEASURES[measure].axis})`}`;
  const lead = MEASURES[measure].key, others = keys.filter((k) => k !== measure);
  const figure = (k: Measure) => k === "sorties" ? now.total.count : MEASURES[k].format(now.total[MEASURES[k].key]);
  return (
    <>
      <div className="band"><div className="page">
        <h1>Dashboard</h1>
        <ul className="filters" aria-label="Période">{(Object.keys(PERIODS) as Period[]).map((p) => (
          <li key={p}><Link href={href({ par: p })} scroll={false} aria-current={p === period ? "true" : undefined}>{PERIODS[p]}</Link></li>
        ))}</ul>
        <dl className="figures lead">{[measure, ...others].map((k, i) => (
          <div key={k}><dt>{i ? SHORT_TILE[k] : MEASURES[k].label}{!i && `, ${CURRENT[period].toLowerCase()}`}</dt><dd>{figure(k)}</dd></div>
        ))}</dl>
      </div></div>

      <div className="page stack">
        <ul className="filters" aria-label="Sport">
          <li><Link href={href({ sport: null })} scroll={false} aria-current={sport ? undefined : "true"}>Tous</Link></li>
          {present.map((s) => (
            <li key={s}><Link href={href({ sport: s })} scroll={false} aria-current={s === sport ? "true" : undefined}>
              <span className="dot" style={{ background: `var(--sport-${s})` }} />{SPORTS[s]}
            </Link></li>
          ))}
        </ul>
        {!sport && present.includes("ski_alpin") && <p className="muted">Ski alpin, {CURRENT[period].toLowerCase()} : {fmtM(now.bySport.ski_alpin?.descentM ?? 0)} de dénivelé négatif, à part du dénivelé positif.</p>}

        {sport === "chasse" && <Hunting asked={Number(q.saison)} href={(saison) => href({ saison })} />}

        {period !== "total" && <>
          <section className="card">
            <h2>{title}</h2>
            <ul className="filters" aria-label="Mesure">{keys.map((k) => (
              <li key={k}><Link href={href({ mesure: k, recul: back ? String(back) : null })} scroll={false} aria-current={k === measure ? "true" : undefined}>{MEASURES[k].label}</Link></li>
            ))}</ul>
            <Bars measure={measure} bars={list.map((b) => {
              const names = label(b.start, period);
              return { key: b.start, ...names, total: b.total[lead], parts: sports.flatMap((s) => { const value = b.bySport[s]?.[lead] ?? 0; return value > 0 ? [{ sport: s, value }] : []; }) };
            })} />
            <nav className="pager" aria-label="Autres périodes">
              {older ? <Link href={href({ recul: String(back + 1) })} scroll={false}>Plus ancien</Link> : <span />}
              {back > 0 && <Link href={href({ recul: back > 1 ? String(back - 1) : null })} scroll={false}>Plus récent</Link>}
            </nav>
          </section>
          <section className="card"><h2>Détail</h2><table>
            <thead><tr><th>Période</th>{heads}</tr></thead>
            <tbody>{[...list].reverse().map((b) => <tr key={b.start}><td>{label(b.start, period).long}</td>{cells(b.total, keys)}</tr>)}</tbody>
          </table></section>
        </>}

        {period === "total" && !sport && <section className="card"><h2>Par sport</h2><table>
          <thead><tr><th>Sport</th>{heads}</tr></thead>
          <tbody>{present.map((s) => <tr key={s}><td><span className="dot" style={{ background: `var(--sport-${s})` }} />{SPORTS[s]}</td>{cells(now.bySport[s]!, keys)}</tr>)}</tbody>
        </table></section>}
      </div>
    </>
  );
}
