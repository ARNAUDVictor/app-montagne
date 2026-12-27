import { countsAscent, type Sport } from "./sports.ts";

export const PERIODS = { semaine: "Semaine", mois: "Mois", annee: "Année", total: "Total" } as const;
export type Period = keyof typeof PERIODS;
export const isPeriod = (v: unknown): v is Period => typeof v === "string" && Object.hasOwn(PERIODS, v);

export type Outing = { startedAt: Date; sport: Sport; distanceM: number | null; ascentM: number | null; descentM: number | null; durationS: number | null };
export type Totals = { count: number; distanceM: number; ascentM: number; descentM: number; durationS: number };
export type Bucket = { start: string; total: Totals; bySport: Partial<Record<Sport, Totals>> };

const paris = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Premier jour (AAAA-MM-JJ) de la période, à l'heure de Paris. Les semaines commencent le lundi. */
export function periodStart(date: Date, period: Exclude<Period, "total">): string {
  const day = paris.format(date);
  if (period === "annee") return `${day.slice(0, 4)}-01-01`;
  if (period === "mois") return `${day.slice(0, 7)}-01`;
  const t = Date.parse(day);
  return iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY);
}

/** Décale un début de période de `n` périodes. */
export function shift(start: string, period: Exclude<Period, "total">, n: number): string {
  const d = new Date(start);
  if (period === "semaine") d.setUTCDate(d.getUTCDate() + 7 * n);
  else if (period === "mois") d.setUTCMonth(d.getUTCMonth() + n);
  else d.setUTCFullYear(d.getUTCFullYear() + n);
  return iso(d.getTime());
}

export const empty = (): Totals => ({ count: 0, distanceM: 0, ascentM: 0, descentM: 0, durationS: 0 });
function add(t: Totals, o: Outing) {
  t.count++; t.distanceM += o.distanceM ?? 0; t.descentM += o.descentM ?? 0; t.durationS += o.durationS ?? 0;
  if (countsAscent(o.sport)) t.ascentM += o.ascentM ?? 0;
}
export function sum(outings: Outing[]): Pick<Bucket, "total" | "bySport"> {
  const total = empty(), bySport: Bucket["bySport"] = {};
  for (const o of outings) { add(total, o); add(bySport[o.sport] ??= empty(), o); }
  return { total, bySport };
}

/** Périodes consécutives, y compris les vides, de la plus ancienne à celle qui commence à `last`. */
export function buckets(outings: Outing[], period: Exclude<Period, "total">, last: string, count: number): Bucket[] {
  const groups = Map.groupBy(outings, (o) => periodStart(o.startedAt, period));
  return Array.from({ length: count }, (_, i) => {
    const start = shift(last, period, i - count + 1);
    return { start, ...sum(groups.get(start) ?? []) };
  });
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...o, timeZone: "UTC" });
const dayMonth = fmt({ day: "numeric", month: "short" }), month = fmt({ month: "short" }), monthYear = fmt({ month: "long", year: "numeric" }), full = fmt({ day: "numeric", month: "long", year: "numeric" });
export function label(start: string, period: Exclude<Period, "total">): { short: string; long: string } {
  const d = new Date(start);
  if (period === "annee") return { short: start.slice(0, 4), long: start.slice(0, 4) };
  if (period === "mois") return { short: month.format(d), long: monthYear.format(d) };
  return { short: dayMonth.format(d), long: `Semaine du ${full.format(d)}` };
}
