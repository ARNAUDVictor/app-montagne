import { fmtDuration, fmtKm, fmtM } from "./format.ts";
import { countsAscent, type Sport } from "./sports.ts";
import type { Totals } from "./stats.ts";

/** `unit` convertit la valeur stockée vers l'unité affichée sur l'axe. */
export const MEASURES = {
  distance: { label: "Distance", axis: "km", key: "distanceM", unit: 1000, format: fmtKm },
  denivele: { label: "Dénivelé positif", axis: "m", key: "ascentM", unit: 1, format: fmtM },
  descente: { label: "Dénivelé négatif", axis: "m", key: "descentM", unit: 1, format: fmtM },
  duree: { label: "Durée", axis: "h", key: "durationS", unit: 3600, format: fmtDuration },
  sorties: { label: "Nombre de sorties", axis: "sorties", key: "count", unit: 1, format: (n: number) => `${n} ${n > 1 ? "sorties" : "sortie"}` },
} as const satisfies Record<string, { label: string; axis: string; key: keyof Totals; unit: number; format: (n: number) => string }>;
export type Measure = keyof typeof MEASURES;
/** Les quatre mesures d'une vue : le ski alpin cumule sa descente, le reste sa montée. La première s'affiche à l'ouverture. */
export const measuresFor = (sport: Sport | null): Measure[] => [sport && !countsAscent(sport) ? "descente" : "denivele", "distance", "duree", "sorties"];
export const isMeasure = (v: unknown): v is Measure => typeof v === "string" && Object.hasOwn(MEASURES, v);
