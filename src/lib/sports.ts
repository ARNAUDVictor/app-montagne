/** L'ordre fixe l'empilement des barres : deux couleurs voisines y restent distinctes pour un daltonien. */
export const SPORTS = {
  rando: "Randonnée", trail: "Trail", course: "Course à pied", raquettes: "Raquettes", ski_rando: "Ski de randonnée",
  ski_alpin: "Ski alpin", velo: "Vélo et VTT", chasse: "Chasse", autre: "Autre",
} as const;
export type Sport = keyof typeof SPORTS;
/** Couleurs des traces sur la carte ; les mêmes, avec leur version sombre, sont dans globals.css. */
export const SPORT_COLORS: Record<Sport, string> = {
  rando: "#00b894", trail: "#f2a600", course: "#ee7fac", raquettes: "#008a17", ski_rando: "#257de0",
  ski_alpin: "#ec4647", velo: "#6a4ce2", chasse: "#f47230", autre: "#666666",
};
export const isSport = (v: unknown): v is Sport => typeof v === "string" && Object.hasOwn(SPORTS, v);

export const POINT_KINDS = { tir: "Point de tir", animal: "Point de l'animal", autre: "Autre repère" } as const;
export type PointKind = keyof typeof POINT_KINDS;
export const isPointKind = (v: unknown): v is PointKind => typeof v === "string" && Object.hasOwn(POINT_KINDS, v);
/** Les points de tir et d'animal sont réservés aux sorties de chasse. */
export const allowsKind = (sport: string, kind: PointKind) => kind === "autre" || sport === "chasse";
/** L'espèce indiquée sur un point aussi. */
export const allowsAnimal = (sport: string) => sport === "chasse";

/** Le ski alpin monte en remontée mécanique : son dénivelé n'entre pas dans les totaux. */
export const countsAscent = (sport: Sport) => sport !== "ski_alpin";

/** Accepte les libellés FIT (« alpineSkiing backcountry »), Garmin (« backcountry_skiing ») et GPX. */
export function toSport(raw: string | null | undefined): Sport {
  const s = (raw ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (s.includes("hunting") || s.includes("chasse")) return "chasse";
  if ((s.includes("backcountry") && /ski|snowboard/.test(s)) || /skitour|skimountaineering|skiderando/.test(s)) return "ski_rando";
  if (/hiking|randonn/.test(s)) return "rando";
  if (/snowshoe|raquettes/.test(s)) return "raquettes";
  if (/trailrun|runningtrail|^trail$/.test(s)) return "trail";
  if (/alpineski|downhillski|resortski|snowboard|skialpin$|skidepiste/.test(s)) return "ski_alpin";
  if (/motor|transition/.test(s)) return "autre";
  if (/cycling|cyclisme|cyclocross|biking|ebike|mtb|vtt|bmx|virtualride|^velo/.test(s)) return "velo";
  if (/running|jogging|coursea?pied|^run$|(virtual|ultra|obstacle)run/.test(s)) return "course";
  return "autre";
}
