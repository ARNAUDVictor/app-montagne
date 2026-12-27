"use client";

import { useState } from "react";
import { ActionForm } from "@/app/action-form";
import { createPointAction } from "@/app/actions";
import { ANIMALS } from "@/lib/animals";
import type { State } from "@/lib/state";

/** Formulaire du point posé sur la carte. Sans position, il attend que la carte soit touchée. */
export function NewPoint({ activityId, at, kinds, firing, onSaved, onClose }: {
  activityId: number; at: [lon: number, lat: number] | null; kinds: [string, string][]; firing: { id: number; name: string }[]; onSaved: () => void; onClose: () => void;
}) {
  const hunting = kinds.some(([k]) => k === "tir");
  // Après le point de tir vient le plus souvent celui de l'animal.
  const [kind, setKind] = useState(hunting ? (firing.length ? "animal" : "tir") : "autre");
  const save = async (state: State, form: FormData): Promise<State> => {
    const result = await createPointAction(activityId, state, form);
    if (result && !result.errors.length) { onSaved(); if (kind === "tir") setKind("animal"); }
    return result;
  };
  return (
    <div className="new-point">
      <p><strong>{at ? "Fais glisser le repère pour l'ajuster" : "Touche la carte à l'endroit du point"}</strong></p>
      {/* Hors du formulaire, qui se vide après chaque envoi. */}
      <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type du point">{kinds.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <ActionForm action={save} label="Enregistrer le point" busy="Enregistrement…" disabled={!at}>
        <input type="hidden" name="lon" value={at?.[0] ?? ""} /><input type="hidden" name="lat" value={at?.[1] ?? ""} />
        <input type="hidden" name="kind" value={kind} />
        {hunting && <select name="animal" aria-label="Animal"><option value="">Animal non précisé</option>{Object.entries(ANIMALS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
        {kind === "animal" && firing.length > 0 && <select name="shotFrom" key={firing.length} defaultValue={firing.at(-1)!.id} aria-label="Tir">
          <option value="">Sans tir</option>{firing.map((p) => <option key={p.id} value={p.id}>Tiré depuis {p.name}</option>)}
        </select>}
        <input name="name" maxLength={255} placeholder="Nom, facultatif" aria-label="Nom du point" autoComplete="off" />
      </ActionForm>
      <button type="button" className="plain" onClick={onClose}>Terminer</button>
    </div>
  );
}
