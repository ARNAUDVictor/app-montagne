"use client";

import { useEffect, useRef, useState } from "react";

const NEW = "+";

/** L'arme d'un point de tir : une de celles déjà saisies, ou une nouvelle. Le formulaire reçoit un seul champ `weapon`. */
export function WeaponSelect({ weapons, initial = null, of = "" }: { weapons: string[]; initial?: string | null; of?: string }) {
  const [adding, setAdding] = useState(false);
  const select = useRef<HTMLSelectElement>(null);
  const known = initial && !weapons.includes(initial) ? [initial, ...weapons] : weapons, listed = known.length > 0;
  // Après chaque envoi le formulaire revient à ses valeurs de départ.
  useEffect(() => {
    const form = select.current?.form, reset = () => setAdding(false);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [listed]);
  if (!listed) return <input name="weapon" maxLength={64} placeholder="Arme, facultatif" aria-label={`Arme${of}`} autoComplete="off" />;
  return (
    <>
      <select ref={select} name={adding ? undefined : "weapon"} defaultValue={initial ?? ""} onChange={(e) => setAdding(e.target.value === NEW)} aria-label={`Arme${of}`}>
        <option value="">Arme non précisée</option>
        {known.map((w) => <option key={w} value={w}>{w}</option>)}
        <option value={NEW}>Nouvelle arme…</option>
      </select>
      {adding && <input name="weapon" required autoFocus maxLength={64} placeholder="Nom de l'arme" aria-label={`Nouvelle arme${of}`} autoComplete="off" />}
    </>
  );
}
