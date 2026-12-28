"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { isAnimal } from "@/lib/animals";
import { db } from "@/lib/db";
import { activities } from "@/lib/db/schema";
import { groundAltitude } from "@/lib/elevation";
import { runSync } from "@/lib/garmin/auto";
import { createPoint, deletePoint, setPoint, setShot } from "@/lib/import/save";
import { ImportError } from "@/lib/import/types";
import { linkPhoto } from "@/lib/photos";
import { parseDetails, parseWeapon } from "@/lib/shots";
import { requireLogin } from "@/lib/session";
import { isPointKind, isSport } from "@/lib/sports";
import { plural, type State } from "@/lib/state";

/** Les identifiants viennent du navigateur : rien d'autre qu'un entier ne doit atteindre la base. */
function idOf(v: unknown): number {
  const id = typeof v === "number" || typeof v === "string" ? Number(v) : NaN;
  if (!Number.isSafeInteger(id) || id < 1) throw new ImportError("Demande inconnue.");
  return id;
}
const pointIdOf = (v: FormDataEntryValue | null) => (v ? idOf(v) : null);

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

export async function linkPhotoAction(photoId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => { await linkPhoto(idOf(photoId), pointIdOf(form.get("pointId"))); return { message: "Lien enregistré.", errors: [] }; });
}

export async function sportAction(activityId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => {
    const sport = form.get("sport");
    if (!isSport(sport)) throw new ImportError("Sport inconnu.");
    await db().update(activities).set({ sport }).where(eq(activities.id, idOf(activityId)));
    return { message: "Sport enregistré.", errors: [] };
  });
}

function readPoint(form: FormData) {
  const kind = form.get("kind"), animal = form.get("animal") || null;
  if (!isPointKind(kind)) throw new ImportError("Type de point inconnu.");
  if (animal !== null && !isAnimal(animal)) throw new ImportError("Animal inconnu.");
  return { kind, animal, weapon: parseWeapon(form), shotFromId: form.has("shotFrom") ? pointIdOf(form.get("shotFrom")) : undefined };
}

export async function createPointAction(activityId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => {
    const text = (k: string) => { const v = form.get(k); return typeof v === "string" ? v : ""; };
    const point = readPoint(form), lat = parseFloat(text("lat")), lon = parseFloat(text("lon"));
    const id = idOf(activityId), altM = await groundAltitude(lat, lon);
    await createPoint(id, { ...point, lat, lon, altM, name: text("name") });
    return { message: altM === null ? "Point enregistré, sans altitude : l'IGN ne l'a pas donnée." : "Point enregistré.", errors: [] };
  });
}

export async function deletePointAction(pointId: number): Promise<State> {
  return guarded(async () => { await deletePoint(idOf(pointId)); return { message: "Point supprimé.", errors: [] }; });
}

export async function pointAction(pointId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => {
    const { kind, animal, weapon, shotFromId } = readPoint(form);
    await setPoint(idOf(pointId), kind, animal, shotFromId, weapon);
    return { message: "Point enregistré.", errors: [] };
  });
}

export async function shotAction(pointId: number, _: State, form: FormData): Promise<State> {
  return guarded(async () => { await setShot(idOf(pointId), parseDetails(form)); return { message: "Tir enregistré.", errors: [] }; });
}
