/** Appellations de chasse. Chaque type a son dessin dans public/animaux ; le premier représente aussi l'animal sans type. */
export const SPECIES = {
  chamois: { name: "Chamois", types: { bouc: "Bouc", chevre: "Chèvre", eterlou: "Éterlou", cabri: "Cabri" } },
  cerf: { name: "Cerf", types: { male: "Mâle adulte", daguet: "Daguet", biche: "Biche", bichette: "Bichette", faon: "Faon" } },
  chevreuil: { name: "Chevreuil", types: { brocard: "Brocard", chevrette: "Chevrette", chevrillard: "Chevrillard" } },
  sanglier: { name: "Sanglier", types: { male: "Mâle", laie: "Laie", rousse: "Bête rousse", marcassin: "Marcassin" } },
} as const;
export type Species = keyof typeof SPECIES;
/** « cerf_biche », ou « cerf » quand le type n'est pas précisé. */
export type Animal = { [S in Species]: S | `${S}_${keyof (typeof SPECIES)[S]["types"] & string}` }[Species];

/** Les types d'un animal : clé enregistrée et nom. */
export const typesOf = (s: Species) => Object.entries(SPECIES[s].types).map(([t, name]) => [`${s}_${t}` as Animal, name as string] as const);
export const ANIMALS = Object.fromEntries((Object.keys(SPECIES) as Species[]).flatMap((s) =>
  [[s, SPECIES[s].name], ...typesOf(s).map(([key, name]) => [key, `${SPECIES[s].name}, ${name.toLowerCase()}`])])) as Record<Animal, string>;
export const isAnimal = (v: unknown): v is Animal => typeof v === "string" && Object.hasOwn(ANIMALS, v);
export const speciesOf = (a: Animal) => a.split("_")[0] as Species;
export const animalIcon = (a: Animal) => `/animaux/${a.includes("_") ? a : typesOf(a as Species)[0][0]}.svg`;
