import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import exifr from "exifr";
import sharp from "sharp";
import { db } from "./db/index.ts";
import { activities, photos, points } from "./db/schema.ts";
import { validPosition } from "./import/geo.ts";
import { ImportError } from "./import/types.ts";

const MIMES: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const dir = () => path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR ?? "./data", "photos");
const files = (key: string) => ({ original: path.join(dir(), `${key}.orig`), preview: path.join(dir(), `${key}.webp`) });

async function checkPoint(activityId: number, pointId: number | null) {
  if (pointId === null) return;
  const [p] = await db().select({ id: points.id }).from(points).where(and(eq(points.id, pointId), eq(points.activityId, activityId)));
  if (!p) throw new ImportError("Ce point n'appartient pas à cette sortie.");
}

export async function addPhoto(activityId: number, pointId: number | null, name: string, bytes: Uint8Array): Promise<number> {
  const [a] = await db().select({ id: activities.id }).from(activities).where(eq(activities.id, activityId));
  if (!a) throw new ImportError("Cette sortie n'existe plus.");
  await checkPoint(activityId, pointId);
  const format = await sharp(bytes).metadata().then((m) => m.format, () => undefined);
  const mime = format && MIMES[format];
  if (!mime) throw new ImportError("Photo non reconnue : utilise JPEG, PNG ou WebP.");
  const preview = await sharp(bytes).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()
    .catch(() => { throw new ImportError("Cette photo est abîmée."); });
  const gps = await exifr.gps(bytes).catch(() => undefined);
  const located = gps && validPosition(gps.latitude, gps.longitude) ? gps : null;

  const key = randomUUID(), f = files(key);
  await mkdir(dir(), { recursive: true });
  try {
    await Promise.all([writeFile(f.original, bytes), writeFile(f.preview, preview)]);
    const [{ id }] = await db().insert(photos).values({
      activityId, pointId, fileKey: key, originalName: name.slice(0, 255), mime, lat: located?.latitude ?? null, lon: located?.longitude ?? null,
    }).$returningId();
    return id;
  } catch (e) {
    await Promise.all([rm(f.original, { force: true }), rm(f.preview, { force: true })]);
    throw e;
  }
}

export async function linkPhoto(id: number, pointId: number | null) {
  const [p] = await db().select().from(photos).where(eq(photos.id, id));
  if (!p) throw new ImportError("Cette photo n'existe plus.");
  await checkPoint(p.activityId, pointId);
  await db().update(photos).set({ pointId }).where(eq(photos.id, id));
}

export async function readPhoto(id: number, original: boolean) {
  const [p] = await db().select().from(photos).where(eq(photos.id, id));
  if (!p) return null;
  const f = files(p.fileKey);
  return { bytes: await readFile(original ? f.original : f.preview), mime: original ? p.mime : "image/webp" };
}
