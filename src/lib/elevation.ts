import { validPosition } from "./import/geo.ts";

const SERVICE = "https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json";

/** Altitude du terrain selon l'IGN, pour un point posé à la main. `null` hors couverture ou si le service ne répond pas. */
export async function groundAltitude(lat: number, lon: number, get: typeof fetch = fetch): Promise<number | null> {
  if (!validPosition(lat, lon)) return null;
  const query = new URLSearchParams({ lon: lon.toFixed(6), lat: lat.toFixed(6), resource: "ign_rge_alti_wld", zonly: "true" });
  try {
    const res = await get(`${SERVICE}?${query}`, { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!res.ok) return null;
    const alt = ((await res.json()) as { elevations?: unknown[] }).elevations?.[0];
    // Le service rend −99999 là où il n'a pas de donnée.
    return typeof alt === "number" && alt > -1000 && alt < 9000 ? alt : null;
  } catch { return null; }
}
