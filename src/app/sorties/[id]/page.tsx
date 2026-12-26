import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ActionForm } from "@/app/action-form";
import { linkPhotoAction, pointKindAction, sportAction } from "@/app/actions";
import { UploadForm } from "@/app/upload-form";
import { db } from "@/lib/db";
import { activities, photos, points, tracks } from "@/lib/db/schema";
import { fmtDate, fmtDuration, fmtKm, fmtM } from "@/lib/format";
import { requireLogin } from "@/lib/session";
import { allowsKind, isSport, POINT_KINDS, type PointKind, SPORT_COLORS, SPORTS } from "@/lib/sports";
import { samples } from "@/lib/track";
import { OutingView } from "./outing-view";

const options = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => <option key={k} value={k}>{v}</option>);

/** Types proposés pour cette sortie, plus celui que le point a déjà. */
const kindOptions = (sport: string, current?: string) =>
  options(Object.fromEntries(Object.entries(POINT_KINDS).filter(([k]) => k === current || allowsKind(sport, k as PointKind))));

export default async function Outing({ params }: { params: Promise<{ id: string }> }) {
  await requireLogin();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const [[a], pts, pics, [track]] = await Promise.all([
    db().select().from(activities).where(eq(activities.id, id)),
    db().select().from(points).where(eq(points.activityId, id)).orderBy(points.recordedAt, points.id),
    db().select().from(photos).where(eq(photos.activityId, id)).orderBy(photos.id),
    db().select().from(tracks).where(eq(tracks.activityId, id)),
  ]);
  if (!a) notFound();
  const pointOptions = <><option value="">Toute la sortie</option>{pts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</>;
  return (
    <>
      <h1>{a.name}</h1>
      <p className="muted">{fmtDate(a.startedAt)}</p>
      <dl>
        <div><dt>Distance</dt><dd>{fmtKm(a.distanceM)}</dd></div>
        <div><dt>Montée</dt><dd>{fmtM(a.ascentM)}</dd></div>
        <div><dt>Descente</dt><dd>{fmtM(a.descentM)}</dd></div>
        <div><dt>Durée</dt><dd>{fmtDuration(a.durationS)}</dd></div>
        <div><dt>Altitude max</dt><dd>{fmtM(a.maxAltM)}</dd></div>
      </dl>
      <ActionForm action={sportAction.bind(null, id)} label="Changer" busy="…">
        <select name="sport" key={a.sport} defaultValue={a.sport} aria-label="Sport">{options(SPORTS)}</select>
      </ActionForm>

      <OutingView ignKey={process.env.IGN_API_KEY || null}
        samples={track ? samples(JSON.parse(track.points)) : []} color={SPORT_COLORS[isSport(a.sport) ? a.sport : "autre"]}
        points={pts.map((p) => ({ id: p.id, kind: p.kind, name: p.name, lat: p.lat, lon: p.lon, altM: p.altM }))}
        photos={pics.flatMap((p) => {
          // Sans position propre, la photo prend celle du point auquel elle est liée.
          const at = p.lat !== null && p.lon !== null ? { lat: p.lat, lon: p.lon } : pts.find((q) => q.id === p.pointId);
          return at ? [{ id: p.id, name: p.originalName, lat: at.lat, lon: at.lon }] : [];
        })}
      />

      <h2>Points</h2>
      <UploadForm to={`/envoi?type=points&sortie=${id}`} label="Ajouter les points" busy="Ajout…">
        <input type="file" name="files" multiple accept=".gpx" aria-label="Fichier GPX de points" />
        <select name="kind" key={a.sport} aria-label="Type des points">{kindOptions(a.sport)}</select>
      </UploadForm>
      {!allowsKind(a.sport, "tir") && <p className="muted">Pour ajouter des points de tir, passe d'abord cette sortie en « Chasse ».</p>}
      {pts.length > 0 && <div className="scroll"><table>
        <thead><tr><th>Nom</th><th>Position</th><th>Altitude</th><th>Type</th></tr></thead>
        <tbody>{pts.map((p) => (
          <tr key={p.id}>
            <td>{p.name}{p.note && <div className="muted">{p.note}</div>}</td><td>{p.lat.toFixed(5)}, {p.lon.toFixed(5)}</td><td>{fmtM(p.altM)}</td>
            <td><ActionForm action={pointKindAction.bind(null, p.id)} label="Changer" busy="…">
              <select name="kind" key={p.kind} defaultValue={p.kind} aria-label={`Type de ${p.name}`}>{kindOptions(a.sport, p.kind)}</select>
            </ActionForm></td>
          </tr>
        ))}</tbody>
      </table></div>}

      <h2>Photos</h2>
      <UploadForm to={`/envoi?type=photos&sortie=${id}`} label="Ajouter les photos" busy="Envoi…">
        <input type="file" name="files" multiple accept="image/jpeg,image/png,image/webp" aria-label="Photos" />
        <select name="pointId" aria-label="Lier à">{pointOptions}</select>
      </UploadForm>
      <div className="photos">{pics.map((p) => (
        <figure key={p.id}>
          <a href={`/photos/${p.id}?original`}><img src={`/photos/${p.id}`} alt={p.originalName} loading="lazy" /></a>
          <figcaption><ActionForm action={linkPhotoAction.bind(null, p.id)} label="Lier" busy="…">
            <select name="pointId" key={p.pointId} defaultValue={p.pointId ?? ""} aria-label={`Lier ${p.originalName} à`}>{pointOptions}</select>
          </ActionForm></figcaption>
        </figure>
      ))}</div>
    </>
  );
}
