import { distanceM } from "./import/geo.ts";
import type { TrackPoint } from "./import/types.ts";

/** Point de la fiche : distance parcourue en mètres depuis le départ. */
export type Sample = { lon: number; lat: number; alt: number | null; dist: number };
const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** Réduit la trace à ce que l'écran peut montrer. Les distances viennent de la trace complète. */
export function samples(track: TrackPoint[], max = 3000): Sample[] {
  const step = Math.max(1, Math.ceil(track.length / max));
  const out: Sample[] = [];
  let dist = 0;
  track.forEach((p, i) => {
    if (i) dist += distanceM(track[i - 1], p);
    if (i % step === 0 || i === track.length - 1) out.push({ lon: round(p[0]), lat: round(p[1]), alt: p[2], dist: Math.round(dist) });
  });
  return out;
}

/** Douglas-Peucker : ne garde que les points qui s'écartent de la ligne de plus de `tolerance` mètres. */
export function simplify(track: TrackPoint[], tolerance = 15): [number, number][] {
  if (!track.length) return [];
  const ky = 111_195, kx = ky * Math.cos((track[0][1] * Math.PI) / 180);
  const xy = track.map((p) => [p[0] * kx, p[1] * ky]);
  const keep = new Uint8Array(track.length);
  keep[0] = keep[track.length - 1] = 1;
  const stack: [number, number][] = [[0, track.length - 1]];
  for (let range = stack.pop(); range; range = stack.pop()) {
    const [from, to] = range, [ax, ay] = xy[from], dx = xy[to][0] - ax, dy = xy[to][1] - ay, len = dx * dx + dy * dy;
    let far = tolerance ** 2, index = -1;
    for (let i = from + 1; i < to; i++) {
      const px = xy[i][0] - ax, py = xy[i][1] - ay;
      const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > far) { far = d; index = i; }
    }
    if (index > 0) { keep[index] = 1; stack.push([from, index], [index, to]); }
  }
  return track.filter((_, i) => keep[i]).map((p) => [round(p[0]), round(p[1])]);
}

/** Croquis de la trace pour la liste : au plus 48 points, centrés dans un carré de 64 avec 9 de marge. */
export function sketch(line: [number, number][]): string {
  if (!line.length) return "";
  const kx = Math.cos((line[0][1] * Math.PI) / 180), step = Math.max(1, (line.length - 1) / 47);
  const pts = Array.from({ length: Math.min(48, line.length) }, (_, i) => line[Math.round(i * step)]).map(([lon, lat]) => [lon * kx, -lat]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = 46 / (Math.max(w, h) || 1);
  return pts.map(([x, y]) => `${(32 + (x - x0 - w / 2) * k).toFixed(1)},${(32 + (y - y0 - h / 2) * k).toFixed(1)}`).join(" ");
}
