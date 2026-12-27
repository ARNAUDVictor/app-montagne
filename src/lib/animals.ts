const SPECIES = { chamois: "Chamois", cerf: "Cerf", chevreuil: "Chevreuil", sanglier: "Sanglier" } as const;
const KINDS = { male: "mâle", femelle: "femelle", petit: "petit" } as const;
export type Animal = `${keyof typeof SPECIES}_${keyof typeof KINDS}`;

/** Chaque clé a son dessin dans public/animaux. */
export const ANIMALS = Object.fromEntries(
  Object.entries(SPECIES).flatMap(([s, species]) => Object.entries(KINDS).map(([k, kind]) => [`${s}_${k}`, `${species}, ${kind}`])),
) as Record<Animal, string>;
export const isAnimal = (v: unknown): v is Animal => typeof v === "string" && Object.hasOwn(ANIMALS, v);
export const animalIcon = (a: Animal) => `/animaux/${a}.svg`;
