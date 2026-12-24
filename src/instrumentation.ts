/** Au démarrage du serveur : met la base à jour, puis programme la synchronisation. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { migrate } = await import("drizzle-orm/mysql2/migrator");
  const { db } = await import("./lib/db");
  await migrate(db(), { migrationsFolder: "./drizzle" });
  const { scheduleSync } = await import("./lib/garmin/auto");
  scheduleSync(Number(process.env.GARMIN_SYNC_HOURS ?? 6));
}
