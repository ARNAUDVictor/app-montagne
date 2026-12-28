"use client";

import { useEffect, useRef, useState } from "react";
import type { Animal } from "@/lib/animals";
import { AnimalSelect } from "./animal-select";
import { WeaponSelect } from "./weapon-select";

/** Ce qu'on précise selon le type du point : l'arme pour un tir, l'animal pour les autres. */
export function PointDetails({ kind, weapons, weapon, animals, animal, of }: {
  kind: string; weapons: string[]; weapon?: string | null; animals: boolean; animal?: Animal | null; of?: string;
}) {
  if (kind === "tir") return <WeaponSelect weapons={weapons} initial={weapon} of={of} />;
  return animals && <AnimalSelect initial={animal} of={of} />;
}

type Props = Omit<Parameters<typeof PointDetails>[0], "kind"> & {
  kinds: [string, string][]; kind?: string; label: string;
  /** Points de tir auxquels relier un point d'animal ; absent, le choix n'est pas proposé. */
  firing?: { id: number; name: string }[]; shotFromId?: number | null;
};

/** Le type d'un point et ses précisions, dans un formulaire. */
export function PointFields({ kinds, kind: first = kinds[0][0], label, firing, shotFromId, ...details }: Props) {
  const [kind, setKind] = useState(first);
  const select = useRef<HTMLSelectElement>(null);
  // Après chaque envoi le formulaire revient à ses valeurs de départ : les autres champs doivent suivre le type.
  useEffect(() => {
    const form = select.current?.form, reset = () => setKind(first);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [first]);
  return (
    <>
      <select ref={select} name="kind" defaultValue={first} onChange={(e) => setKind(e.target.value)} aria-label={label}>
        {kinds.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <PointDetails kind={kind} {...details} />
      {kind === "animal" && firing && <select name="shotFrom" defaultValue={shotFromId ?? ""} aria-label={`Tir${details.of ?? ""}`}>
        <option value="">{firing.length ? "Tiré depuis…" : "Aucun point de tir"}</option>
        {firing.map((p) => <option key={p.id} value={p.id}>Tiré depuis {p.name}</option>)}
      </select>}
    </>
  );
}
