import { pool } from "../src/lib/db/index.ts";
import { GarminClient } from "../src/lib/garmin/client.ts";
import { syncGarmin } from "../src/lib/garmin/sync.ts";
import { ImportError } from "../src/lib/import/types.ts";

try {
  const r = await syncGarmin(new GarminClient(process.env.GARMIN_API_KEY ?? ""), { log: console.log });
  for (const e of r.errors) console.error(e);
  console.log(`${r.listed} sorties chez Garmin, ${r.created} ajoutées, ${r.linked} rattachées à une sortie existante, ${r.withoutTrack} sans trace, ${r.errors.length} erreurs.`);
  if (r.oldest) console.log(`Sortie la plus ancienne : ${r.oldest.toISOString().slice(0, 10)}.`);
  if (r.errors.length) process.exitCode = 1;
} catch (e) {
  if (!(e instanceof ImportError)) throw e;
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await pool().end();
}
