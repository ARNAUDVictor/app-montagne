const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Paris" });
export const fmtDate = (d: Date) => date.format(d);
export const fmtKm = (m: number | null) => (m === null ? "–" : `${(m / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km`);
export const fmtM = (m: number | null) => (m === null ? "–" : `${Math.round(m).toLocaleString("fr-FR")} m`);
export function fmtDuration(s: number | null) {
  if (s === null) return "–";
  const min = Math.round(s / 60);
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}
const day = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" });
export const fmtDay = (d: Date) => day.format(d);
