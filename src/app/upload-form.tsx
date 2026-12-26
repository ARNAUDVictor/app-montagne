"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { State } from "@/lib/state";
import { ActionForm } from "./action-form";

const failure = (message: string): State => ({ message: "", errors: [message] });

/** Formulaire de fichiers. L'adresse `to` vérifie la connexion avant de lire l'envoi, ce qu'une action de serveur ne permet pas. */
export function UploadForm({ to, label, busy, children }: { to: string; label: string; busy: string; children: ReactNode }) {
  const router = useRouter();
  const send = async (_: State, form: FormData): Promise<State> => {
    try {
      const res = await fetch(to, { method: "POST", body: form });
      if (res.ok) router.refresh();
      // Le serveur web peut refuser lui-même un envoi trop gros, avec une page HTML.
      if (!res.headers.get("content-type")?.includes("json")) return failure(res.status === 413 ? "Envoi trop gros : 100 Mo au plus à la fois." : `L'envoi a échoué (erreur ${res.status}).`);
      return await res.json();
    } catch { return failure("L'envoi a échoué : vérifie ta connexion et la taille des fichiers."); }
  };
  return <ActionForm action={send} label={label} busy={busy}>{children}</ActionForm>;
}
