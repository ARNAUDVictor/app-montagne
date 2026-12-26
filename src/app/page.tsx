import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { activities, tracks } from "@/lib/db/schema";
import { readSyncStatus, syncRunning } from "@/lib/garmin/auto";
import { fmtDate, fmtDuration, fmtKm, fmtM } from "@/lib/format";
import { isSport, SPORT_COLORS, SPORTS, type Sport } from "@/lib/sports";
import { requireLogin } from "@/lib/session";
import { ActionForm } from "./action-form";
import { syncAction } from "./actions";
import { OverviewMap } from "./overview-map";
import { UploadForm } from "./upload-form";

export default async function Home({ searchParams }: { searchParams: Promise<{ sport?: string | string[] }> }) {
  await connection();
  await requireLogin();
  const sync = await readSyncStatus();
  const { sport: asked } = await searchParams;
  const sport = isSport(asked) ? asked : null;
  const all = await db().select({ activity: activities, overview: tracks.overview }).from(activities)
    .leftJoin(tracks, eq(tracks.activityId, activities.id)).orderBy(desc(activities.startedAt));
  const shown = sport ? all.filter((r) => r.activity.sport === sport) : all;
  const rows = shown.map((r) => r.activity);
  const lines = shown.flatMap(({ activity: a, overview }) => overview === null ? [] : [{
    id: a.id, name: a.name, date: fmtDate(a.startedAt), color: SPORT_COLORS[isSport(a.sport) ? a.sport : "autre"],
    line: JSON.parse(overview) as [number, number][],
  }]);
  const present = (Object.keys(SPORTS) as Sport[]).filter((s) => all.some((r) => r.activity.sport === s));
  return (
    <>
      <h1>Mes sorties</h1>
      {all.length > 0 && <>
        <ul className="filters" aria-label="Filtrer par sport">
          <li><Link href="/" scroll={false} aria-current={sport ? undefined : "true"}>Tous</Link></li>
          {present.map((s) => (
            <li key={s}><Link href={`/?sport=${s}`} scroll={false} aria-current={s === sport ? "true" : undefined}>
              <span className="swatch" style={{ background: SPORT_COLORS[s] }} />{SPORTS[s]}
            </Link></li>
          ))}
        </ul>
        <OverviewMap items={lines} sport={sport} ignKey={process.env.IGN_API_KEY || null} />
      </>}
      <h2>{rows.length} {rows.length > 1 ? "sorties" : "sortie"}</h2>
      {rows.length > 0 && (
        <div className="scroll"><table>
          <thead><tr><th>Sortie</th><th>Date</th><th>Sport</th><th>Distance</th><th>D+</th><th>Durée</th></tr></thead>
          <tbody>{rows.map((a) => (
            <tr key={a.id}>
              <td><Link href={`/sorties/${a.id}`}>{a.name}</Link></td><td>{fmtDate(a.startedAt)}</td>
              <td>{isSport(a.sport) ? SPORTS[a.sport] : a.sport}</td>
              <td>{fmtKm(a.distanceM)}</td><td>{fmtM(a.ascentM)}</td><td>{fmtDuration(a.durationS)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <h2>Importer</h2>
      <p className="muted">{syncRunning() ? "Synchronisation Garmin en cours." : sync?.lastOkAt ? `Dernière synchronisation Garmin réussie : ${fmtDate(sync.lastOkAt)}.` : "Garmin n'a pas encore été synchronisé."}</p>
      {sync?.error && <p className="errors" style={{ whiteSpace: "pre-line" }}>Dernier essai{sync.lastRunAt && `, ${fmtDate(sync.lastRunAt)}`} : {sync.error}</p>}
      <ActionForm action={syncAction} label="Synchroniser Garmin" busy="Synchronisation…" />
      <UploadForm to="/envoi?type=sorties" label="Importer" busy="Import…">
        <input type="file" name="files" multiple accept=".fit,.gpx,.zip" aria-label="Fichiers FIT, GPX ou ZIP" />
      </UploadForm>
    </>
  );
}
