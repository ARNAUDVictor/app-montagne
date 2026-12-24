// npm run import -- dossier-ou-fichiers : FIT, GPX, ou l'archive complète exportée depuis Garmin.
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { pool } from "../src/lib/db/index.ts";
import { importFiles } from "../src/lib/import/save.ts";

async function* walk(p: string): AsyncGenerator<string> {
  if ((await stat(p)).isDirectory()) for (const e of await readdir(p)) yield* walk(path.join(p, e));
  else if (/\.(fit|gpx|zip)$/i.test(p)) yield p;
}
const args = process.argv.slice(2);
if (!args.length) { console.error("Indique un fichier ou un dossier à importer."); process.exit(1); }
const total = { created: 0, known: 0, ignored: 0, errors: 0 };
for (const arg of args) for await (const p of walk(arg)) {
  const r = await importFiles([{ name: path.basename(p), bytes: await readFile(p) }]);
  total.created += r.created; total.known += r.known; total.ignored += r.ignored; total.errors += r.errors.length;
  for (const e of r.errors) console.error(e);
}
await pool().end();
console.log(`${total.created} sorties ajoutées, ${total.known} déjà présentes, ${total.ignored} fichiers sans sortie, ${total.errors} erreurs.`);
