"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { activities } from "@/lib/db/schema";
import { runSync } from "@/lib/garmin/auto";
import { setPointKind } from "@/lib/import/save";
import { ImportError } from "@/lib/import/types";
import { linkPhoto } from "@/lib/photos";
import { requireLogin } from "@/lib/session";
import { isPointKind, isSport } from "@/lib/sports";
import { plural, type State } from "@/lib/state";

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
    await setPointKind(pointId, kind);
    return { message: "Type enregistré.", errors: [] };
  });
}
