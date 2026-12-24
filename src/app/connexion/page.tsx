import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/app/action-form";
import { isLoggedIn } from "@/lib/session";
import { loginAction } from "./actions";

export const metadata: Metadata = { title: "Connexion" };

export default async function Login() {
  if (await isLoggedIn()) redirect("/");
  return (
    <>
      <h1>Connexion</h1>
      <ActionForm action={loginAction} label="Se connecter" busy="Connexion…">
        <label>Mot de passe <input type="password" name="password" autoComplete="current-password" required /></label>
      </ActionForm>
    </>
  );
}
