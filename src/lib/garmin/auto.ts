import { eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { syncStatus } from "../db/schema.ts";
import { ImportError } from "../import/types.ts";
import { GarminClient } from "./client.ts";
import { syncGarmin, type SyncReport } from "./sync.ts";

const store = globalThis as unknown as { garminSync?: Promise<SyncReport> | null; garminTimer?: NodeJS.Timeout };
const ROW = 1;
type Status = Partial<Omit<typeof syncStatus.$inferInsert, "id">>;
const note = (s: Status) => db().insert(syncStatus).values({ id: ROW, ...s }).onDuplicateKeyUpdate({ set: s });

/** Une seule synchronisation à la fois : une seconde demande rejoint celle en cours. */
export function runSync(client = () => new GarminClient(process.env.GARMIN_API_KEY ?? "")): Promise<SyncReport> {
  return store.garminSync ??= (async () => {
    try {
      const report = await syncGarmin(client());
      await note({ lastRunAt: new Date(), lastOkAt: new Date(), error: report.errors.length ? report.errors.join("\n").slice(0, 5000) : null });
      return report;
    } catch (e) {
      // Le détail d'une erreur imprévue va dans le journal du serveur, pas à l'écran.
      if (!(e instanceof ImportError)) console.error("Synchronisation Garmin :", e);
      await note({ lastRunAt: new Date(), error: e instanceof ImportError ? e.message : "Erreur imprévue, voir le journal du serveur." }).catch(console.error);
      throw e;
    }
  })().finally(() => { store.garminSync = null; });
}

export const syncRunning = () => !!store.garminSync;
export async function readSyncStatus() { return (await db().select().from(syncStatus).where(eq(syncStatus.id, ROW)))[0] ?? null; }

/** Vérifie chaque heure si la dernière tentative est assez ancienne : un redémarrage ne relance donc pas tout. */
export function scheduleSync(hours: number) {
  if (store.garminTimer || !process.env.GARMIN_API_KEY || !(hours > 0)) return;
  const tick = async () => {
    try {
      const last = (await readSyncStatus())?.lastRunAt;
      if (!last || Date.now() - last.getTime() >= hours * 3_600_000 - 60_000) await runSync();
    } catch (e) { if (!(e instanceof ImportError)) console.error(e); }
  };
  store.garminTimer = setInterval(tick, 3_600_000);
  setTimeout(tick, 10_000);
}
