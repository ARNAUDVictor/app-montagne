import { eq, lte } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, readSession, SESSION_DAYS, type Session } from "./auth.ts";
import { db } from "./db/index.ts";
import { sessions } from "./db/schema.ts";

const COOKIE = "session";

/** Sans réglage complet, personne n'entre. */
export function authConfig(): { secret: string; stored: string } | null {
  const secret = process.env.SESSION_SECRET ?? "", stored = process.env.APP_PASSWORD_HASH ?? "";
  return secret.length >= 32 && stored ? { secret, stored } : null;
}

async function currentSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value, config = authConfig();
  return config && readSession(token, config.secret, config.stored);
}

export async function isLoggedIn(): Promise<boolean> {
  const session = await currentSession();
  return !!session && (await db().select({ id: sessions.id }).from(sessions).where(eq(sessions.id, session.id))).length > 0;
}

/** À appeler en tête de chaque page et de chaque action. */
export async function requireLogin(): Promise<void> {
  if (!(await isLoggedIn())) redirect("/connexion");
}

export async function openSession(config: { secret: string; stored: string }) {
  const { token, id, expiresAt } = createSession(config.secret, config.stored);
  await db().delete(sessions).where(lte(sessions.expiresAt, new Date()));
  await db().insert(sessions).values({ id, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400,
  });
}

export async function closeSession() {
  const session = await currentSession();
  if (session) await db().delete(sessions).where(eq(sessions.id, session.id));
  (await cookies()).delete(COOKIE);
}
