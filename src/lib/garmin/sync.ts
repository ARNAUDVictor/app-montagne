import { isNotNull } from "drizzle-orm";
import { db } from "../db/index.ts";
import { activities } from "../db/schema.ts";
import { expand, parseActivityFile } from "../import/files.ts";
import { hash, saveActivity } from "../import/save.ts";
import { ImportError, type ParsedActivity } from "../import/types.ts";
import { GarminHttpError, type GarminActivity, type GarminClient } from "./client.ts";

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Résumé JSON : sert de nom et de sport, et remplace le fichier pour une sortie saisie à la main. */
export function fromSummary(g: GarminActivity): ParsedActivity {
  const gmt = typeof g.startTimeGMT === "string" ? new Date(`${g.startTimeGMT.replace(" ", "T").replace(/(\.\d+)?Z?$/, "")}Z`) : null;
  if (!gmt || Number.isNaN(gmt.getTime())) throw new ImportError("date de départ absente de la réponse Garmin.");
  return {
    name: typeof g.activityName === "string" ? g.activityName : null,
    sourceSport: (g.activityType as { typeKey?: string } | undefined)?.typeKey ?? null,
    startedAt: gmt, durationS: num(g.elapsedDuration) ?? num(g.duration), movingS: num(g.movingDuration), distanceM: num(g.distance),
    ascentM: num(g.elevationGain), descentM: num(g.elevationLoss), minAltM: num(g.minElevation), maxAltM: num(g.maxElevation),
    track: [], points: [],
  };
}

export type SyncReport = { listed: number; created: number; linked: number; withoutTrack: number; oldest: Date | null; errors: string[] };

/** Parcourt toute la liste à chaque fois : une sortie en échec est ainsi retentée à la synchronisation suivante. */
export async function syncGarmin(client: GarminClient, { pageSize = 50, pauseMs = 500, log = (_: string) => {} } = {}): Promise<SyncReport> {
  const report: SyncReport = { listed: 0, created: 0, linked: 0, withoutTrack: 0, oldest: null, errors: [] };
  const known = new Set((await db().select({ id: activities.garminId }).from(activities).where(isNotNull(activities.garminId))).map((r) => r.id));
  const seen = new Set<number>();
  for (let start = 0; ; start += pageSize) {
    const page = await client.list(start, pageSize);
    const fresh = page.filter((g) => Number.isSafeInteger(g.activityId) && !seen.has(g.activityId));
    if (!fresh.length) return report;
    for (const g of fresh) {
      seen.add(g.activityId);
      report.listed++;
      try {
        const summary = fromSummary(g);
        if (!report.oldest || summary.startedAt < report.oldest) report.oldest = summary.startedAt;
        if (known.has(g.activityId)) continue;
        const { parsed, fileHash } = await readFile(client, g.activityId);
        const merged = parsed ? { ...parsed, name: summary.name ?? parsed.name, sourceSport: summary.sourceSport ?? parsed.sourceSport } : summary;
        const { created } = await saveActivity(merged, { garminId: g.activityId, fileHash });
        if (created) report.created++; else report.linked++;
        if (!merged.track.length) report.withoutTrack++;
        log(`${merged.startedAt.toISOString().slice(0, 10)} ${merged.name ?? "Sortie"}`);
        await new Promise((r) => setTimeout(r, pauseMs));
      } catch (e) {
        if (!(e instanceof ImportError) || (e instanceof GarminHttpError && [401, 403, 429].includes(e.status))) throw e;
        report.errors.push(`Sortie ${g.activityId} : ${e.message}`);
      }
    }
  }
}

async function readFile(client: GarminClient, id: number): Promise<{ parsed: ParsedActivity | null; fileHash?: string }> {
  let zip: Uint8Array;
  try { zip = await client.download(id); } catch (e) {
    if (e instanceof GarminHttpError && e.status === 404) return { parsed: null };
    throw e;
  }
  for (const entry of expand({ name: "garmin.zip", bytes: zip })) {
    const parsed = parseActivityFile(entry);
    if (parsed) return { parsed, fileHash: hash(entry.bytes) };
  }
  return { parsed: null };
}
