"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { State } from "@/app/actions";
import { checkPassword, LoginLimiter } from "@/lib/auth";
import { authConfig, closeSession, openSession } from "@/lib/session";

const store = globalThis as unknown as { loginLimiter?: LoginLimiter };
const limiter = store.loginLimiter ??= new LoginLimiter();
const refuse = (e: string): State => ({ message: "", errors: [e] });

export async function loginAction(_: State, form: FormData): Promise<State> {
  const config = authConfig();
  if (!config) return refuse("Le mot de passe n'est pas configuré sur le serveur (voir DEPLOIEMENT.md).");
  // Dernière adresse de la liste : celle qu'ajoute notre serveur web, les autres peuvent être inventées.
  const who = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
  if (!limiter.allow(who)) return refuse("Trop d'essais. Attends un quart d'heure.");
  const password = form.get("password");
  if (typeof password !== "string" || password.length > 200 || !(await checkPassword(password, config.stored))) return refuse("Mot de passe incorrect.");
  limiter.reset(who);
  await openSession(config);
  redirect("/");
}

export async function logoutAction() {
  await closeSession();
  redirect("/connexion");
}
