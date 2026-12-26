import { refused } from "@/lib/envoi";
import { ImportError } from "@/lib/import/types";
import { isLoggedIn } from "@/lib/session";
import type { Report } from "@/lib/state";
import { receiveOutings, receivePhotos, receivePoints } from "@/lib/uploads";

const fail = (status: number, message: string) => Response.json({ message: "", errors: [message] } satisfies Report, { status });

/** Reçoit les fichiers. Rien n'est lu tant que la connexion, l'origine et la taille ne sont pas vérifiées. */
export async function POST(req: Request) {
  if (!(await isLoggedIn())) return fail(401, "Ta session est terminée : reconnecte-toi.");
  const no = refused(req.headers);
  if (no) return fail(no.status, no.message);

  const query = new URL(req.url).searchParams, type = query.get("type"), id = Number(query.get("sortie"));
  if (type !== "sorties" && !(["points", "photos"].includes(type ?? "") && Number.isSafeInteger(id) && id > 0)) return fail(400, "Envoi inconnu.");
  let form: FormData;
  try { form = await req.formData(); } catch { return fail(400, "L'envoi est incomplet : recommence."); }
  try {
    return Response.json(await (type === "sorties" ? receiveOutings(form) : type === "points" ? receivePoints(id, form) : receivePhotos(id, form)));
  } catch (e) {
    if (e instanceof ImportError) return fail(422, e.message);
    throw e;
  }
}
