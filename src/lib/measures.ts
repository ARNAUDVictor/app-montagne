import { fmtDuration, fmtKm, fmtM } from "./format.ts";
import type { Totals } from "./stats.ts";

/** `unit` convertit la valeur stockée vers l'unité affichée sur l'axe. */
export const MEASURES = {
  distance: { label: "Distance", axis: "km", key: "distanceM", unit: 1000, format: fmtKm },
  denivele: { label: "Dénivelé positif", axis: "m", key: "ascentM", unit: 1, format: fmtM },
  duree: { label: "Durée", axis: "h", key: "durationS", unit: 3600, format: fmtDuration },
  sorties: { label: "Nombre de sorties", axis: "sorties", key: "count", unit: 1, format: (n: number) => `${n} ${n > 1 ? "sorties" : "sortie"}` },
} as const satisfies Record<string, { label: string; axis: string; key: keyof Totals; unit: number; format: (n: number) => string }>;
export type Measure = keyof typeof MEASURES;
export const isMeasure = (v: unknown): v is Measure => typeof v === "string" && Object.hasOwn(MEASURES, v);
