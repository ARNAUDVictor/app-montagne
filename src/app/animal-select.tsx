"use client";

import { useEffect, useRef, useState } from "react";
import { SPECIES, speciesOf, typesOf, type Animal, type Species } from "@/lib/animals";

/** L'animal, puis son type. Le formulaire reçoit un seul champ `animal`. */
export function AnimalSelect({ initial = null, of = "" }: { initial?: Animal | null; of?: string }) {
  const first = initial ? speciesOf(initial) : "";
  const [species, setSpecies] = useState<Species | "">(first);
  const select = useRef<HTMLSelectElement>(null);
  // Après chaque envoi le formulaire revient à ses valeurs de départ : la seconde liste doit suivre la première.
  useEffect(() => {
    const form = select.current?.form, reset = () => setSpecies(first);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [first]);
  return (
    <>
      <select ref={select} defaultValue={first} onChange={(e) => setSpecies(e.target.value as Species | "")} aria-label={`Animal${of}`}>
        <option value="">Animal non précisé</option>
        {Object.entries(SPECIES).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}
      </select>
      {species && <select name="animal" key={species} defaultValue={initial && species === first ? initial : species} aria-label={`Type d'animal${of}`}>
        <option value={species}>Type non précisé</option>
        {typesOf(species).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>}
    </>
  );
}
