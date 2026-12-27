import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** État pour la mise en ligne automatique. Seule adresse ouverte sans connexion avec /connexion : ne rien y ajouter de privé. */
export async function GET() {
  const commit = process.env.COMMIT || null;
  try {
    await db().execute(sql`select 1`);
    return Response.json({ etat: "ok", commit }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ etat: "base injoignable", commit }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
