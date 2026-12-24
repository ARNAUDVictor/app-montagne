import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, SESSION_DAYS, validSession } from "./auth.ts";

const COOKIE = "session";

/** Sans réglage complet, personne n'entre. */
export function authConfig(): { secret: string; stored: string } | null {
  const secret = process.env.SESSION_SECRET ?? "", stored = process.env.APP_PASSWORD_HASH ?? "";
  return secret.length >= 32 && stored ? { secret, stored } : null;
}

export async function isLoggedIn(): Promise<boolean> {
  const config = authConfig();
  return !!config && validSession((await cookies()).get(COOKIE)?.value, config.secret, config.stored);
}

/** À appeler en tête de chaque page et de chaque action. */
export async function requireLogin(): Promise<void> {
  if (!(await isLoggedIn())) redirect("/connexion");
}

export async function openSession(config: { secret: string; stored: string }) {
  (await cookies()).set(COOKIE, createSession(config.secret, config.stored), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400,
  });
}
export async function closeSession() { (await cookies()).delete(COOKIE); }
