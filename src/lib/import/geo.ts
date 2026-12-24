import type { TrackPoint } from "./types.ts";

export const validPosition = (lat: number, lon: number) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

export function distanceM(a: TrackPoint, b: TrackPoint): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2
    + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Dénivelés cumulés. Le seuil évite de compter le bruit de l'altimètre comme de la montée. */
export function climb(alts: number[], threshold = 5): { ascentM: number; descentM: number } {
  let ascentM = 0, descentM = 0, ref = alts[0] ?? 0;
  for (const alt of alts) {
    const d = alt - ref;
    if (Math.abs(d) < threshold) continue;
    if (d > 0) ascentM += d; else descentM -= d;
    ref = alt;
  }
  return { ascentM, descentM };
}

export function altitudeRange(track: TrackPoint[]) {
  let min = Infinity, max = -Infinity;
  for (const p of track) if (p[2] !== null) { min = Math.min(min, p[2]); max = Math.max(max, p[2]); }
  return max === -Infinity ? { minAltM: null, maxAltM: null } : { minAltM: min, maxAltM: max };
}
