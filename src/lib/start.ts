import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { db } from "./db/index.ts";
import { scheduleSync } from "./garmin/auto.ts";

/** Réessaie `run` jusqu'à ce qu'il réussisse, au plus `tries` fois. */
export async function retry(run: () => Promise<unknown>, tries: number, delayMs: number): Promise<void> {
  for (let i = 1; ; i++) {
    try { await run(); return; } catch (e) {
      if (i >= tries) throw e;
      await new Promise((done) => setTimeout(done, delayMs));
    }
  }
}

/**
 * Après un redémarrage de la machine, l'application peut démarrer avant sa base : on l'attend.
 * En cas d'échec, on quitte pour que Docker relance l'application. Sinon Next.js resterait en marche
 * en répondant « 500 » à toutes les pages, même une fois la base revenue.
 */
export async function start() {
  try {
    await retry(() => db().execute(sql`select 1`), 30, 2000);
    await migrate(db(), { migrationsFolder: "./drizzle" });
  } catch (e) {
    if (process.env.NODE_ENV !== "production") throw e;
    console.error("Démarrage impossible, la base ne répond pas ou sa mise à jour a échoué :", e);
    process.exit(1);
  }
  scheduleSync(Number(process.env.GARMIN_SYNC_HOURS ?? 6));
}
