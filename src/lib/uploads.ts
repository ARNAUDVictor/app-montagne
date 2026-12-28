import { isAnimal } from "./animals.ts";
import { parseGpxPoints } from "./import/gpx.ts";
import { addPoints, importFiles } from "./import/save.ts";
import { ImportError } from "./import/types.ts";
import { addPhoto } from "./photos.ts";
import { parseWeapon } from "./shots.ts";
import { isPointKind } from "./sports.ts";
import { plural, type Report } from "./state.ts";

const read = async (f: File) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
const uploads = (form: FormData) => form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);

export async function receiveOutings(form: FormData): Promise<Report> {
  const files = uploads(form);
  if (!files.length) throw new ImportError("Choisis au moins un fichier.");
  const r = await importFiles(await Promise.all(files.map(read)));
  const parts = [plural(r.created, "sortie ajoutée", "sorties ajoutées")];
  if (r.known) parts.push(plural(r.known, "déjà présente", "déjà présentes"));
  if (r.ignored) parts.push(plural(r.ignored, "fichier sans sortie", "fichiers sans sortie"));
  return { message: `${parts.join(", ")}.`, errors: r.errors };
}

export async function receivePoints(activityId: number, form: FormData): Promise<Report> {
  const kind = form.get("kind"), animal = form.get("animal") || null, files = uploads(form);
  if (!isPointKind(kind) || !files.length) throw new ImportError("Choisis un fichier GPX.");
  if (animal !== null && !isAnimal(animal)) throw new ImportError("Animal inconnu.");
  let added = 0;
  const errors: string[] = [];
  for (const f of files) {
    try { added += await addPoints(activityId, parseGpxPoints((await read(f)).bytes), kind, animal, parseWeapon(form)); }
    catch (e) { if (!(e instanceof ImportError)) throw e; errors.push(`${f.name} : ${e.message}`); }
  }
  return { message: `${plural(added, "point ajouté", "points ajoutés")}.`, errors };
}

export async function receivePhotos(activityId: number, form: FormData): Promise<Report> {
  const files = uploads(form);
  if (!files.length) throw new ImportError("Choisis au moins une photo.");
  const pointId = Number(form.get("pointId")) || null;
  let added = 0;
  const errors: string[] = [];
  for (const f of files) {
    try { await addPhoto(activityId, pointId, f.name, (await read(f)).bytes); added++; }
    catch (e) { if (!(e instanceof ImportError)) throw e; errors.push(`${f.name} : ${e.message}`); }
  }
  return { message: `${plural(added, "photo ajoutée", "photos ajoutées")}.`, errors };
}
