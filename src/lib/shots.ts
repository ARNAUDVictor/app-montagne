import { isAnimal, type Animal } from "./animals.ts";
import { distanceM } from "./import/geo.ts";
import { ImportError } from "./import/types.ts";

type Place = { lat: number; lon: number; altM: number | null };
export type Flight = {
  /** À plat, comme sur la carte. */
  distanceM: number;
  /** De l'arme à l'animal, dénivelé compris. Inconnue, comme les deux suivants, si une altitude manque. */
  lineM: number | null;
  /** Positif si l'animal est plus haut que le tireur. */
  riseM: number | null;
  angleDeg: number | null;
  /** Du tireur vers l'animal, en degrés depuis le nord. */
  bearingDeg: number;
};

export function shotStats(from: Place, to: Place): Flight {
  const rad = Math.PI / 180, dLon = (to.lon - from.lon) * rad, a = from.lat * rad, b = to.lat * rad;
  const flat = distanceM([from.lon, from.lat, null, null], [to.lon, to.lat, null, null]);
  const bearing = Math.atan2(Math.sin(dLon) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dLon)) / rad;
  const riseM = from.altM === null || to.altM === null ? null : to.altM - from.altM;
  return {
    distanceM: flat, riseM, bearingDeg: (bearing + 360) % 360,
    lineM: riseM === null ? null : Math.hypot(flat, riseM),
    angleDeg: riseM === null ? null : Math.atan2(riseM, flat) / rad,
  };
}

const WINDS = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest"];
export const compass = (deg: number) => WINDS[Math.round(deg / 45) % 8];
/** « +12 » ou « −12 », sans signe pour zéro. */
export const signed = (n: number) => { const r = Math.round(n) || 0; return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toLocaleString("fr-FR")}`; };

export type Details = { hit: boolean | null; rounds: number | null };
type HuntPoint = Place & Details & { id: number; weapon: string | null; kind: string; animal: string | null; shotFromId: number | null };
/** `id` : le point qui porte le résultat et les coups ; l'arme est celle du point de tir. `to` et `flight` manquent si l'animal n'a pas de point. */
export type Shot<P extends HuntPoint = HuntPoint> = Details & { id: number; weapon: string | null; from: P; to: P | null; animal: Animal | null; flight: Flight | null };

/** Les tirs d'une ou plusieurs sorties : un par animal relié, et un par point de tir sans animal. */
export function shotsOf<P extends HuntPoint>(points: P[]): Shot<P>[] {
  const targets = Map.groupBy(points.filter((p) => p.kind === "animal"), (p) => p.shotFromId);
  return points.filter((p) => p.kind === "tir").flatMap((from) => (targets.get(from.id) ?? [null]).map((to) => {
    const { id, hit, rounds } = to ?? from, weapon = to?.weapon ?? from.weapon, animal = to?.animal ?? from.animal;
    return { id, hit, weapon, rounds, from, to, animal: isAnimal(animal) ? animal : null, flight: to && shotStats(from, to) };
  }));
}

export function parseDetails(form: FormData): Details {
  const hit = form.get("hit"), rounds = form.get("rounds");
  const n = rounds ? Number(rounds) : null;
  if (n !== null && !(Number.isInteger(n) && n >= 1 && n <= 99)) throw new ImportError("Le nombre de coups va de 1 à 99.");
  return { hit: hit === "touche" ? true : hit === "manque" ? false : null, rounds: n };
}
/** L'arme saisie ; `undefined` si le formulaire n'a pas ce champ. */
export function parseWeapon(form: FormData): string | null | undefined {
  const weapon = form.get("weapon");
  return typeof weapon === "string" ? weapon.trim().replace(/\s+/g, " ").slice(0, 64) || null : undefined;
}

export type Tally = { shots: number; rounds: number; hits: number; judged: number };
/** Distance de tir : à vol d'oiseau si les altitudes sont connues, sinon à plat. */
export const range = (f: Flight) => f.lineM ?? f.distanceM;
function tally(shots: Shot[]): Tally {
  const judged = shots.filter((s) => s.hit !== null);
  return { shots: shots.length, rounds: shots.reduce((n, s) => n + (s.rounds ?? 0), 0), hits: judged.filter((s) => s.hit).length, judged: judged.length };
}
export function summary(shots: Shot[]) {
  const ranges = shots.flatMap((s) => (s.flight ? [range(s.flight)] : []));
  const by = <K,>(key: (s: Shot) => K) => [...Map.groupBy(shots, key)].map(([k, list]) => ({ key: k, name: list[0].weapon, ...tally(list) })).sort((a, b) => b.shots - a.shots);
  return {
    ...tally(shots), measured: ranges.length,
    averageM: ranges.length ? ranges.reduce((a, b) => a + b, 0) / ranges.length : null,
    longestM: ranges.length ? Math.max(...ranges) : null,
    byAnimal: by((s) => s.animal), byWeapon: by((s) => s.weapon?.toLowerCase() ?? null),
  };
}
export const rate = (t: Tally) => (t.judged ? `${Math.round((t.hits / t.judged) * 100)} %` : "–");

const paris = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit" });
/** Une saison de chasse va du 1er juillet au 30 juin ; elle porte l'année où elle commence. */
export function season(date: Date): number {
  const [year, month] = paris.format(date).split("-").map(Number);
  return month >= 7 ? year : year - 1;
}
