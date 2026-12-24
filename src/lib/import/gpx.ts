import { XMLParser, XMLValidator } from "fast-xml-parser";
import { altitudeRange, climb, distanceM, validPosition } from "./geo.ts";
import { ImportError, type ParsedActivity, type ParsedPoint, type TrackPoint } from "./types.ts";

type Node = Record<string, unknown>;
const LISTS = new Set(["wpt", "trk", "trkseg", "trkpt"]);
const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: "@", removeNSPrefix: true, parseTagValue: false,
  isArray: (name) => LISTS.has(name),
});
const list = (n: unknown): Node[] => (Array.isArray(n) ? n.filter((x) => x && typeof x === "object") : []);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const number = (v: unknown) => { const s = str(v); const n = s === null ? NaN : Number(s); return Number.isFinite(n) ? n : null; };
const date = (v: unknown) => { const d = new Date(str(v) ?? NaN); return Number.isNaN(d.getTime()) ? null : d; };

function root(bytes: Uint8Array): Node {
  const xml = new TextDecoder().decode(bytes);
  if (XMLValidator.validate(xml) !== true) throw new ImportError("Ce fichier GPX est illisible.");
  const gpx = (parser.parse(xml) as Node).gpx;
  if (!gpx || typeof gpx !== "object") throw new ImportError("Ce fichier n'est pas un GPX.");
  return gpx as Node;
}

function waypoints(gpx: Node): ParsedPoint[] {
  return list(gpx.wpt).flatMap((w, i) => {
    const lat = number(w["@lat"]), lon = number(w["@lon"]);
    if (lat === null || lon === null || !validPosition(lat, lon)) return [];
    return [{
      name: (str(w.name) ?? `Point ${i + 1}`).slice(0, 255), lat, lon, altM: number(w.ele),
      recordedAt: date(w.time), note: str(w.desc) ?? str(w.cmt),
    }];
  });
}

/** Points isolés d'un GPX, par exemple des points de tir. */
export function parseGpxPoints(bytes: Uint8Array): ParsedPoint[] {
  const points = waypoints(root(bytes));
  if (!points.length) throw new ImportError("Ce GPX ne contient aucun point isolé (balise wpt).");
  return points;
}

/** Sortie complète : il faut une trace datée. */
export function parseGpx(bytes: Uint8Array): ParsedActivity {
  const gpx = root(bytes);
  const trks = list(gpx.trk);
  const track: TrackPoint[] = [];
  let distance = 0, ascentM = 0, descentM = 0;
  for (const seg of trks.flatMap((t) => list(t.trkseg))) {
    const part: TrackPoint[] = [];
    for (const p of list(seg.trkpt)) {
      const lat = number(p["@lat"]), lon = number(p["@lon"]);
      if (lat === null || lon === null || !validPosition(lat, lon)) continue;
      const t = date(p.time);
      part.push([lon, lat, number(p.ele), t && Math.round(t.getTime() / 1000)]);
    }
    // Par segment : une coupure dans l'enregistrement ne doit pas compter comme un déplacement.
    for (let i = 1; i < part.length; i++) distance += distanceM(part[i - 1], part[i]);
    const c = climb(part.flatMap((p) => (p[2] === null ? [] : [p[2]])));
    ascentM += c.ascentM; descentM += c.descentM;
    for (const p of part) track.push(p);
  }
  if (!track.length) {
    throw new ImportError(list(gpx.wpt).length
      ? "Ce GPX ne contient que des points : ouvre une sortie pour les y ajouter."
      : "Ce GPX ne contient pas de trace.");
  }
  const times = track.flatMap((p) => (p[3] === null ? [] : [p[3]]));
  if (!times.length) throw new ImportError("Cette trace GPX n'a pas de date : ce n'est sans doute pas une sortie enregistrée.");
  const range = altitudeRange(track);
  return {
    name: str(trks[0]?.name) ?? str((gpx.metadata as Node | undefined)?.name),
    sourceSport: str(trks[0]?.type),
    startedAt: new Date(times[0] * 1000),
    durationS: times.at(-1)! - times[0],
    movingS: null,
    distanceM: distance,
    ascentM: range.minAltM === null ? null : ascentM,
    descentM: range.minAltM === null ? null : descentM,
    ...range, track, points: waypoints(gpx),
  };
}
