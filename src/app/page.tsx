import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { activities, tracks } from "@/lib/db/schema";
import { readSyncStatus } from "@/lib/garmin/auto";
import { fmtDate, fmtDay, fmtDuration, fmtKm, fmtM } from "@/lib/format";
import { countsAscent, isSport, SPORT_COLORS, SPORTS, type Sport } from "@/lib/sports";
import { requireLogin } from "@/lib/session";
import { plural } from "@/lib/state";
import { label, periodStart, sum } from "@/lib/stats";
import { sketch } from "@/lib/track";
import { OverviewMap } from "./overview-map";

/** Au-delà, la liste attend un clic : la page reste légère sur téléphone. */
const FIRST = 60;

export default async function Home({ searchParams }: { searchParams: Promise<{ sport?: string | string[]; tout?: string | string[] }> }) {
  await connection();
  await requireLogin();
  const sync = await readSyncStatus();
  const { sport: asked, tout } = await searchParams;
  const sport = isSport(asked) ? asked : null;
  const all = (await db().select({ activity: activities, overview: tracks.overview }).from(activities)
    .leftJoin(tracks, eq(tracks.activityId, activities.id)).orderBy(desc(activities.startedAt)))
    .map(({ activity, overview }) => ({
      ...activity, sport: isSport(activity.sport) ? activity.sport : "autre" as const, line: overview === null ? null : JSON.parse(overview) as [number, number][],
    }));
  const alert = sync?.error && <p className="alert">La dernière synchronisation Garmin a échoué. <Link href="/importer">Voir pourquoi</Link></p>;
  if (!all.length) return (
    <div className="page"><div className="blank">
      <h1>Aucune sortie pour l'instant</h1>
      <p className="muted">Synchronise Garmin ou envoie tes fichiers FIT, GPX ou ZIP : tes sorties apparaîtront ici, sur la carte.</p>
      {alert}<Link className="cta" href="/importer">Importer mes sorties</Link>
    </div></div>
  );

  const shown = sport ? all.filter((a) => a.sport === sport) : all;
  const lines = shown.flatMap(({ id, name, startedAt, sport: s, line }) => line ? [{ id, name, date: fmtDate(startedAt), color: SPORT_COLORS[s], line }] : []);
  const present = (Object.keys(SPORTS) as Sport[]).filter((s) => all.some((a) => a.sport === s));
  const { total } = sum(shown);
  const months = Map.groupBy(shown, (a) => periodStart(a.startedAt, "mois"));
  const listed = new Set((tout ? shown : shown.slice(0, FIRST)).map((a) => a.id));
  return (
    <div className="home">
      <div className="head">
        <div>
          <h1>Mes sorties</h1>
          <p className="muted">{plural(total.count, "sortie", "sorties")}{sport && !countsAscent(sport) ? " et " : ", "}{fmtKm(total.distanceM)}{(!sport || countsAscent(sport)) && ` et ${fmtM(total.ascentM)} de montée`}</p>
        </div>
        {alert}
        <ul className="filters" aria-label="Filtrer par sport">
          <li><Link href="/" scroll={false} aria-current={sport ? undefined : "true"}>Tous</Link></li>
          {present.map((s) => (
            <li key={s}><Link href={`/?sport=${s}`} scroll={false} aria-current={s === sport ? "true" : undefined}>
              <span className="dot" style={{ background: `var(--sport-${s})` }} />{SPORTS[s]}
            </Link></li>
          ))}
        </ul>
      </div>
      <div className="where"><OverviewMap items={lines} sport={sport} ignKey={process.env.IGN_API_KEY || null} /></div>
      <div className="list">
        {[...months].map(([month, outings]) => {
          const visible = outings.filter((a) => listed.has(a.id));
          return visible.length > 0 && <section key={month}>
            <div className="month"><h2>{label(month, "mois").long}</h2><span className="muted">{fmtKm(sum(outings).total.distanceM)}</span></div>
            <ul className="outings">{visible.map((a) => (
              <li key={a.id}><Link href={`/sorties/${a.id}`} prefetch={false}>
                <svg className="sketch" viewBox="0 0 64 64" aria-hidden="true" style={{ stroke: `var(--sport-${a.sport})` }}>{a.line && <polyline points={sketch(a.line)} />}</svg>
                <div>
                  <strong>{a.name}</strong>
                  <small><span className="dot" style={{ background: `var(--sport-${a.sport})` }} />{SPORTS[a.sport]}, {fmtDay(a.startedAt)}</small>
                  <div className="nums"><span>{fmtKm(a.distanceM)}</span><span>{fmtM(a.ascentM)} D+</span><span>{fmtDuration(a.durationS)}</span></div>
                </div>
              </Link></li>
            ))}</ul>
          </section>;
        })}
        {listed.size < shown.length && <Link className="more" scroll={false} href={`/?${sport ? `sport=${sport}&` : ""}tout=1`}>{plural(shown.length - listed.size, "sortie plus ancienne", "sorties plus anciennes")}</Link>}
      </div>
    </div>
  );
}
