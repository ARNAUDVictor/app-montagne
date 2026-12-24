import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { activities } from "@/lib/db/schema";
import { isMeasure, MEASURES, type Measure } from "@/lib/measures";
import { requireLogin } from "@/lib/session";
import { isSport, SPORTS, type Sport } from "@/lib/sports";
import { buckets, isPeriod, label, PERIODS, periodStart, shift, sum, type Outing, type Period, type Totals } from "@/lib/stats";
import { Bars } from "./bars";

export const metadata: Metadata = { title: "Dashboard" };
const keys = Object.keys(MEASURES) as Measure[];
const sports = Object.keys(SPORTS) as Sport[];
const CURRENT = { semaine: "Cette semaine", mois: "Ce mois-ci", annee: "Cette année", total: "Depuis le début" };
const cells = (t: Totals) => keys.map((k) => <td key={k}>{k === "sorties" ? t.count : MEASURES[k].format(t[MEASURES[k].key])}</td>);
const heads = keys.map((k) => <th key={k}>{MEASURES[k].label}</th>);

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  await requireLogin();
  const q = await searchParams;
  const period: Period = isPeriod(q.par) ? q.par : "mois";
  const measure: Measure = isMeasure(q.mesure) ? q.mesure : "distance";
  const sport = isSport(q.sport) ? q.sport : null;
  const back = Math.min(1000, Math.max(0, Math.trunc(Number(q.recul)) || 0));
  const href = (change: Record<string, string | null>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ par: period, mesure: measure, sport, recul: null, ...change })) if (v) p.set(k, v);
    return `/dashboard?${p}`;
  };

  const rows = await db().select({
    startedAt: activities.startedAt, sport: activities.sport, distanceM: activities.distanceM, ascentM: activities.ascentM, durationS: activities.durationS,
  }).from(activities);
  const all: Outing[] = rows.map((r) => ({ ...r, sport: isSport(r.sport) ? r.sport : "autre" }));
  if (!all.length) return <><h1>Dashboard</h1><p>Aucune sortie pour l'instant. <Link href="/">Importe tes sorties</Link> pour voir tes statistiques.</p></>;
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
  return (
    <>
      <h1>Dashboard</h1>
      <div className="row">
        <ul className="filters" aria-label="Période">{(Object.keys(PERIODS) as Period[]).map((p) => (
          <li key={p}><Link href={href({ par: p })} scroll={false} aria-current={p === period ? "true" : undefined}>{PERIODS[p]}</Link></li>
        ))}</ul>
        <ul className="filters" aria-label="Sport">
          <li><Link href={href({ sport: null })} scroll={false} aria-current={sport ? undefined : "true"}>Tous</Link></li>
          {present.map((s) => (
            <li key={s}><Link href={href({ sport: s })} scroll={false} aria-current={s === sport ? "true" : undefined}>
              <span className="swatch" style={{ background: `var(--sport-${s})` }} />{SPORTS[s]}
            </Link></li>
          ))}
        </ul>
      </div>

      <h2>{CURRENT[period]}</h2>
      <dl className="tiles">{keys.map((k) => (
        <div key={k}><dt>{MEASURES[k].label}</dt><dd>{k === "sorties" ? now.total.count : MEASURES[k].format(now.total[MEASURES[k].key])}</dd></div>
      ))}</dl>

      {period !== "total" && <>
        <h2>{title}</h2>
        <ul className="filters" aria-label="Mesure">{keys.map((k) => (
          <li key={k}><Link href={href({ mesure: k, recul: back ? String(back) : null })} scroll={false} aria-current={k === measure ? "true" : undefined}>{MEASURES[k].label}</Link></li>
        ))}</ul>
        <Bars measure={measure} bars={list.map((b) => {
          const names = label(b.start, period), key = MEASURES[measure].key;
          return { key: b.start, ...names, total: b.total[key], parts: sports.flatMap((s) => { const value = b.bySport[s]?.[key] ?? 0; return value > 0 ? [{ sport: s, value }] : []; }) };
        })} />
        <nav className="pager" aria-label="Autres périodes">
          {older ? <Link href={href({ recul: String(back + 1) })} scroll={false}>Plus ancien</Link> : <span />}
          {back > 0 && <Link href={href({ recul: back > 1 ? String(back - 1) : null })} scroll={false}>Plus récent</Link>}
        </nav>
        <div className="scroll"><table>
          <thead><tr><th>Période</th>{heads}</tr></thead>
          <tbody>{[...list].reverse().map((b) => <tr key={b.start}><td>{label(b.start, period).long}</td>{cells(b.total)}</tr>)}</tbody>
        </table></div>
      </>}

      {period === "total" && !sport && <>
        <h2>Par sport</h2>
        <div className="scroll"><table>
          <thead><tr><th>Sport</th>{heads}</tr></thead>
          <tbody>{present.map((s) => <tr key={s}><td><span className="swatch inline" style={{ background: `var(--sport-${s})` }} />{SPORTS[s]}</td>{cells(now.bySport[s]!)}</tr>)}</tbody>
        </table></div>
      </>}
    </>
  );
}
