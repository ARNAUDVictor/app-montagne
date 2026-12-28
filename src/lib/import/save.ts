import { createHash } from "node:crypto";
import { and, between, eq, isNotNull, isNull, or } from "drizzle-orm";
import { db } from "../db/index.ts";
import { activities, points, tracks } from "../db/schema.ts";
import type { Animal } from "../animals.ts";
import { allowsAnimal, allowsKind, toSport, type PointKind } from "../sports.ts";
import type { Details } from "../shots.ts";
import { simplify } from "../track.ts";
import { expand, parseActivityFile, type InputFile } from "./files.ts";
import { validPosition } from "./geo.ts";
import { ImportError, type ParsedActivity, type ParsedPoint, type TrackPoint } from "./types.ts";

export const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const trackRow = (activityId: number, track: TrackPoint[]) =>
  ({ activityId, points: JSON.stringify(track), overview: JSON.stringify(simplify(track)) });
const NOT_HUNTING = "Les points de tir et d'animal sont réservés aux sorties de chasse. Change d'abord le sport de la sortie.";
const NO_ANIMAL = "Un animal ne s'indique que sur une sortie de chasse. Change d'abord le sport de la sortie.";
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

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
/** Quand la sortie n'a qu'un point de tir, les animaux encore sans tir en viennent forcément. */
async function linkOnlyShot(tx: Tx, activityId: number) {
  const shots = await tx.select({ id: points.id }).from(points).where(and(eq(points.activityId, activityId), eq(points.kind, "tir"))).limit(2);
  if (shots.length !== 1) return;
  await tx.update(points).set({ shotFromId: shots[0].id })
    .where(and(eq(points.activityId, activityId), eq(points.kind, "animal"), isNull(points.shotFromId)));
  await moveDetails(tx, activityId);
}
/** Résultat et coups déjà saisis sur un point de tir passent à l'animal qu'on vient de lui relier. L'arme reste au point de tir, ou y revient. */
async function moveDetails(tx: Tx, activityId: number) {
  const linked = await tx.select().from(points).where(and(eq(points.activityId, activityId), isNotNull(points.shotFromId))).orderBy(points.id);
  for (const p of linked) {
    const [shot] = await tx.select({ hit: points.hit, weapon: points.weapon, rounds: points.rounds }).from(points).where(eq(points.id, p.shotFromId!));
    if (!shot) continue;
    if (p.weapon !== null && shot.weapon === null) {
      await tx.update(points).set({ weapon: p.weapon }).where(eq(points.id, p.shotFromId!));
      await tx.update(points).set({ weapon: null }).where(eq(points.id, p.id));
    }
    if (p.hit !== null || p.rounds !== null || (shot.hit === null && shot.rounds === null)) continue;
    await tx.update(points).set({ hit: shot.hit, rounds: shot.rounds }).where(eq(points.id, p.id));
    await tx.update(points).set({ hit: null, rounds: null }).where(eq(points.id, p.shotFromId!));
  }
}

/** Enregistre le résultat et le nombre de coups d'un tir. */
export async function setShot(pointId: number, details: Details): Promise<void> {
  const [point] = await db().select({ kind: points.kind }).from(points).where(eq(points.id, pointId));
  if (point?.kind !== "tir" && point?.kind !== "animal") throw new ImportError("Ce tir n'existe plus.");
  await db().update(points).set(details).where(eq(points.id, pointId));
}

async function checkShot(tx: Tx, activityId: number, shotFromId: number) {
  const [shot] = await tx.select({ id: points.id }).from(points)
    .where(and(eq(points.id, shotFromId), eq(points.activityId, activityId), eq(points.kind, "tir")));
  if (!shot) throw new ImportError("Ce point de tir n'existe plus dans cette sortie.");
}

/** Un point de tir porte une arme et pas d'animal ; les autres points, l'inverse. */
const detailsFor = (kind: PointKind, animal: Animal | null, weapon: string | null) =>
  (kind === "tir" ? { animal: null, weapon } : { animal, weapon: null });

/** Ajoute des points à une sortie. Réimporter le même GPX n'ajoute rien. */
export async function addPoints(activityId: number, parsed: ParsedPoint[], kind: PointKind, animal: Animal | null = null, weapon: string | null = null): Promise<number> {
  return db().transaction(async (tx) => {
    const [activity] = await tx.select({ sport: activities.sport }).from(activities).where(eq(activities.id, activityId)).for("update");
    if (!activity) throw new ImportError("Cette sortie n'existe plus.");
    if (!allowsKind(activity.sport, kind)) throw new ImportError(NOT_HUNTING);
    if (animal && !allowsAnimal(activity.sport)) throw new ImportError(NO_ANIMAL);
    const key = (p: { name: string; lat: number; lon: number }) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)},${p.name}`;
    const seen = new Set((await tx.select().from(points).where(eq(points.activityId, activityId))).map(key));
    const fresh = parsed.filter((p) => !seen.has(key(p)) && seen.add(key(p)));
    if (fresh.length) {
      await tx.insert(points).values(fresh.map((p) => ({ ...p, activityId, kind, ...detailsFor(kind, animal, weapon) })));
      if (kind !== "autre") await linkOnlyShot(tx, activityId);
    }
    return fresh.length;
  });
}

const DEFAULT_NAMES: Record<PointKind, string> = { tir: "Tir", animal: "Animal", autre: "Repère" };
export type NewPoint = { lat: number; lon: number; altM: number | null; name: string; kind: PointKind; animal: Animal | null; weapon?: string | null; shotFromId?: number | null };

/** Enregistre un point posé sur la carte. Sans nom, il prend le numéro suivant : « Tir 2 ». */
export async function createPoint(activityId: number, { name, kind, animal, weapon = null, shotFromId, ...at }: NewPoint): Promise<void> {
  if (!validPosition(at.lat, at.lon)) throw new ImportError("Touche d'abord la carte à l'endroit du point.");
  await db().transaction(async (tx) => {
    const [activity] = await tx.select({ sport: activities.sport }).from(activities).where(eq(activities.id, activityId)).for("update");
    if (!activity) throw new ImportError("Cette sortie n'existe plus.");
    if (!allowsKind(activity.sport, kind)) throw new ImportError(NOT_HUNTING);
    if (animal && !allowsAnimal(activity.sport)) throw new ImportError(NO_ANIMAL);
    const shot = kind === "animal" ? shotFromId ?? null : null;
    if (shot) await checkShot(tx, activityId, shot);
    const names = new Set((await tx.select({ name: points.name }).from(points).where(eq(points.activityId, activityId))).map((p) => p.name));
    let n = 1;
    while (names.has(`${DEFAULT_NAMES[kind]} ${n}`)) n++;
    await tx.insert(points).values({ ...at, activityId, kind, ...detailsFor(kind, animal, weapon), shotFromId: shot, name: name.trim().slice(0, 255) || `${DEFAULT_NAMES[kind]} ${n}` });
    if (shot) await moveDetails(tx, activityId);
    // Un animal posé « sans tir » le reste ; un nouveau tir, s'il est le seul, prend les animaux en attente.
    else if (kind === "tir") await linkOnlyShot(tx, activityId);
  });
}

/** Supprime un point. Ses photos restent dans la sortie ; un animal tiré depuis ce point n'est plus relié. */
export async function deletePoint(pointId: number): Promise<void> {
  await db().delete(points).where(eq(points.id, pointId));
}

/**
 * Change le type d'un point, et son animal ou son arme. Ceux déjà enregistrés restent si la sortie change ensuite de sport.
 * `shotFromId` : le point de tir d'un point d'animal ; `weapon` : l'arme d'un point de tir ; `undefined` ne change rien.
 */
export async function setPoint(pointId: number, kind: PointKind, animal: Animal | null, shotFromId?: number | null, weapon?: string | null): Promise<void> {
  await db().transaction(async (tx) => {
    const [point] = await tx.select({ activityId: points.activityId, kind: points.kind, animal: points.animal, weapon: points.weapon, sport: activities.sport }).from(points)
      .innerJoin(activities, eq(activities.id, points.activityId)).where(eq(points.id, pointId)).for("update");
    if (!point) throw new ImportError("Ce point n'existe plus.");
    if (point.kind !== kind && !allowsKind(point.sport, kind)) throw new ImportError(NOT_HUNTING);
    if (animal && point.animal !== animal && !allowsAnimal(point.sport)) throw new ImportError(NO_ANIMAL);
    if (kind === "animal" && shotFromId) {
      if (shotFromId === pointId) throw new ImportError("Un point ne peut pas être tiré depuis lui-même.");
      await checkShot(tx, point.activityId, shotFromId);
    }
    const wasShot = point.kind === "tir";
    await tx.update(points).set({
      kind, shotFromId: kind === "animal" ? shotFromId : null,
      // Un animal noté sur un point de tir avant que l'arme le remplace n'est pas effacé.
      ...(kind === "tir" ? { weapon, animal: wasShot ? undefined : null } : { animal, weapon: wasShot ? null : undefined }),
    }).where(eq(points.id, pointId));
    // La nouvelle arme vaut pour tous les animaux tirés de ce point.
    if (kind === "tir" && weapon !== undefined && weapon !== point.weapon) await tx.update(points).set({ weapon: null }).where(eq(points.shotFromId, pointId));
    if (kind === "animal" && shotFromId) await moveDetails(tx, point.activityId);
    if (point.kind === kind) return;
    if (wasShot) await tx.update(points).set({ shotFromId: null }).where(eq(points.shotFromId, pointId));
    if (kind !== "autre") await linkOnlyShot(tx, point.activityId);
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
