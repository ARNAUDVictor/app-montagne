import { desc } from "drizzle-orm";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { activities } from "@/lib/db/schema";
import { fmtDate, fmtDuration, fmtKm, fmtM } from "@/lib/format";
import { isSport, SPORTS } from "@/lib/sports";
import { ActionForm } from "./action-form";
import { importAction, syncAction } from "./actions";

export default async function Home() {
  await connection();
  const rows = await db().select().from(activities).orderBy(desc(activities.startedAt));
  return (
    <>
      <h1>Mes sorties</h1>
      <h2>Importer</h2>
      <ActionForm action={syncAction} label="Synchroniser Garmin" busy="Synchronisation…" />
      <ActionForm action={importAction} label="Importer" busy="Import…">
        <input type="file" name="files" multiple accept=".fit,.gpx,.zip" aria-label="Fichiers FIT, GPX ou ZIP" />
      </ActionForm>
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
    </>
  );
}
