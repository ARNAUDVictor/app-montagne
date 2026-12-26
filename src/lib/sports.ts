export const SPORTS = { rando: "Randonnée", ski_rando: "Ski de randonnée", chasse: "Chasse", autre: "Autre" } as const;
export type Sport = keyof typeof SPORTS;
/** Bleu, orange et turquoise restent distincts pour un daltonien. */
export const SPORT_COLORS: Record<Sport, string> = { rando: "#00b894", ski_rando: "#257de0", chasse: "#f47230", autre: "#666666" };
export const isSport = (v: unknown): v is Sport => typeof v === "string" && Object.hasOwn(SPORTS, v);

export const POINT_KINDS = { tir: "Point de tir", autre: "Autre repère" } as const;
export type PointKind = keyof typeof POINT_KINDS;
export const isPointKind = (v: unknown): v is PointKind => typeof v === "string" && Object.hasOwn(POINT_KINDS, v);
/** Les points de tir sont réservés aux sorties de chasse. */
export const allowsKind = (sport: string, kind: PointKind) => kind !== "tir" || sport === "chasse";

/** Accepte les libellés FIT (« alpineSkiing backcountry »), Garmin (« backcountry_skiing ») et GPX. */
export function toSport(raw: string | null | undefined): Sport {
  const s = (raw ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (s.includes("hunting") || s.includes("chasse")) return "chasse";
  if ((s.includes("backcountry") && /ski|snowboard/.test(s)) || /skitour|skimountaineering|skiderando/.test(s)) return "ski_rando";
  if (/hiking|randonn/.test(s)) return "rando";
  return "autre";
}
