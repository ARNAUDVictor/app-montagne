import { createHash } from "node:crypto";
import { and, between, eq, isNull, or } from "drizzle-orm";
import { db } from "../db/index.ts";
import { activities, points, tracks } from "../db/schema.ts";
import { allowsKind, toSport, type PointKind } from "../sports.ts";
import { simplify } from "../track.ts";
import { expand, parseActivityFile, type InputFile } from "./files.ts";
import { ImportError, type ParsedActivity, type ParsedPoint, type TrackPoint } from "./types.ts";

export const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const trackRow = (activityId: number, track: TrackPoint[]) =>
  ({ activityId, points: JSON.stringify(track), overview: JSON.stringify(simplify(track)) });
const NOT_HUNTING = "Les points de tir sont réservés aux sorties de chasse. Change d'abord le sport de la sortie.";
type Origin = { garminId?: number; fileHash?: string };

/** Enregistre une sortie, ou retrouve celle qui existe déjà (même fichier, ou même départ à la seconde près). */
export async function saveActivity(a: ParsedActivity, origin: Origin): Promise<{ id: number; created: boolean }> {
  return db().transaction(async (tx) => {
    const t = a.startedAt.getTime();
    const [known] = await tx.select({ id: activities.id, garminId: activities.garminId, fileHash: activities.fileHash })
      .from(activities).where(or(
        origin.fileHash ? eq(activities.fileHash, origin.fileHash) : undefined,
        origin.garminId ? eq(activities.garminId, origin.garminId) : undefined,
        and(between(activities.startedAt, new Date(t - 1000), new Date(t + 1000)),
          origin.garminId ? isNull(activities.garminId) : undefined),
      )).limit(1);
    if (known) {
      if (origin.garminId && !known.garminId) await tx.update(activities).set({ garminId: origin.garminId }).where(eq(activities.id, known.id));
      if (a.track.length) await tx.insert(tracks).ignore().values(trackRow(known.id, a.track));
      return { id: known.id, created: false };
    }
    const { track, points: pts, name, ...values } = a;
    const [{ id }] = await tx.insert(activities).values({
      ...values, ...origin,
      name: (name ?? "Sortie").slice(0, 255), sport: toSport(a.sourceSport), sourceSport: a.sourceSport?.slice(0, 64) ?? null,
    }).$returningId();
    if (track.length) await tx.insert(tracks).values(trackRow(id, track));
    if (pts.length) await tx.insert(points).values(pts.map((p) => ({ ...p, activityId: id, kind: "autre" })));
    return { id, created: true };
  });
}

/** Ajoute des points à une sortie. Réimporter le même GPX n'ajoute rien. */
export async function addPoints(activityId: number, parsed: ParsedPoint[], kind: PointKind): Promise<number> {
  return db().transaction(async (tx) => {
    const [activity] = await tx.select({ sport: activities.sport }).from(activities).where(eq(activities.id, activityId)).for("update");
    if (!activity) throw new ImportError("Cette sortie n'existe plus.");
    if (!allowsKind(activity.sport, kind)) throw new ImportError(NOT_HUNTING);
    const key = (p: { name: string; lat: number; lon: number }) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)},${p.name}`;
    const seen = new Set((await tx.select().from(points).where(eq(points.activityId, activityId))).map(key));
    const fresh = parsed.filter((p) => !seen.has(key(p)) && seen.add(key(p)));
    if (fresh.length) await tx.insert(points).values(fresh.map((p) => ({ ...p, activityId, kind })));
    return fresh.length;
  });
}

/** Change le type d'un point. Un point de tir déjà enregistré le reste si la sortie change ensuite de sport. */
export async function setPointKind(pointId: number, kind: PointKind): Promise<void> {
  await db().transaction(async (tx) => {
    const [point] = await tx.select({ kind: points.kind, sport: activities.sport }).from(points)
      .innerJoin(activities, eq(activities.id, points.activityId)).where(eq(points.id, pointId)).for("update");
    if (!point) throw new ImportError("Ce point n'existe plus.");
    if (point.kind === kind) return;
    if (!allowsKind(point.sport, kind)) throw new ImportError(NOT_HUNTING);
    await tx.update(points).set({ kind }).where(eq(points.id, pointId));
  });
}

export type ImportReport = { created: number; known: number; ignored: number; errors: string[] };

export async function importFiles(files: Iterable<InputFile>): Promise<ImportReport> {
  const report: ImportReport = { created: 0, known: 0, ignored: 0, errors: [] };
  const fail = (name: string, e: unknown) => {
    if (!(e instanceof ImportError)) throw e;
    report.errors.push(`${name} : ${e.message}`);
  };
  for (const file of files) {
    try {
      for (const entry of expand(file)) {
        try {
          const parsed = parseActivityFile(entry);
          if (!parsed) { report.ignored++; continue; }
          const { created } = await saveActivity(parsed, { fileHash: hash(entry.bytes) });
          if (created) report.created++; else report.known++;
        } catch (e) { fail(entry.name, e); }
      }
    } catch (e) { fail(file.name, e); }
  }
  return report;
}
