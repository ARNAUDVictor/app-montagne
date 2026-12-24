"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { activities, points } from "@/lib/db/schema";
import { runSync } from "@/lib/garmin/auto";
import { parseGpxPoints } from "@/lib/import/gpx";
import { addPoints, importFiles } from "@/lib/import/save";
import { ImportError } from "@/lib/import/types";
import { addPhoto, linkPhoto } from "@/lib/photos";
import { requireLogin } from "@/lib/session";
import { isPointKind, isSport } from "@/lib/sports";

export type State = { message: string; errors: string[] } | null;
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const read = async (f: File) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
const uploads = (form: FormData) => form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
const pointIdOf = (v: FormDataEntryValue | null) => (v ? Number(v) : null);

async function guarded(run: () => Promise<State>): Promise<State> {
  await requireLogin();
  try {
    const state = await run();
    refresh();
    return state;
  } catch (e) {
    if (e instanceof ImportError) return { message: "", errors: [e.message] };
    throw e;
  }
}

export async function importAction(_: State, form: FormData): Promise<State> {
  return guarded(async () => {
    const files = uploads(form);
    if (!files.length) throw new ImportError("Choisis au moins un fichier.");
    const r = await importFiles(await Promise.all(files.map(read)));
    const parts = [plural(r.created, "sortie ajoutée", "sorties ajoutées")];
    if (r.known) parts.push(plural(r.known, "déjà présente", "déjà présentes"));
    if (r.ignored) parts.push(plural(r.ignored, "fichier sans sortie", "fichiers sans sortie"));
    return { message: `${parts.join(", ")}.`, errors: r.errors };
  });
}

export async function syncAction(): Promise<State> {
  return guarded(async () => {
    const running = runSync();
    // Le premier import peut durer : au-delà de 20 s il continue sans bloquer la page.
    const r = await Promise.race([running, new Promise<null>((done) => setTimeout(done, 20_000, null))]);
    if (!r) {
      running.catch(() => {});
      return { message: "La synchronisation continue en arrière-plan. Recharge la page dans quelques minutes.", errors: [] };
    }
    return { message: `${plural(r.created, "sortie ajoutée", "sorties ajoutées")} sur ${r.listed} chez Garmin.`, errors: r.errors };
  });
}

export async function pointsAction(activityId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => {
    const kind = form.get("kind"), files = uploads(form);
    if (!isPointKind(kind) || !files.length) throw new ImportError("Choisis un fichier GPX.");
    let added = 0;
    const errors: string[] = [];
    for (const f of files) {
      try { added += await addPoints(activityId, parseGpxPoints((await read(f)).bytes), kind); }
      catch (e) { if (!(e instanceof ImportError)) throw e; errors.push(`${f.name} : ${e.message}`); }
    }
    return { message: `${plural(added, "point ajouté", "points ajoutés")}.`, errors };
  });
}

export async function photosAction(activityId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => {
    const files = uploads(form);
    if (!files.length) throw new ImportError("Choisis au moins une photo.");
    let added = 0;
    const errors: string[] = [];
    for (const f of files) {
      try { await addPhoto(activityId, pointIdOf(form.get("pointId")), f.name, (await read(f)).bytes); added++; }
      catch (e) { if (!(e instanceof ImportError)) throw e; errors.push(`${f.name} : ${e.message}`); }
    }
    return { message: `${plural(added, "photo ajoutée", "photos ajoutées")}.`, errors };
  });
}

export async function linkPhotoAction(photoId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => { await linkPhoto(photoId, pointIdOf(form.get("pointId"))); return { message: "Lien enregistré.", errors: [] }; });
}

export async function sportAction(activityId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => {
    const sport = form.get("sport");
    if (!isSport(sport)) throw new ImportError("Sport inconnu.");
    await db().update(activities).set({ sport }).where(eq(activities.id, activityId));
    return { message: "Sport enregistré.", errors: [] };
  });
}

export async function pointKindAction(pointId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => {
    const kind = form.get("kind");
    if (!isPointKind(kind)) throw new ImportError("Type de point inconnu.");
    await db().update(points).set({ kind }).where(eq(points.id, pointId));
    return { message: "Type enregistré.", errors: [] };
  });
}
