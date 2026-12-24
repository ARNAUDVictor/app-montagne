import { Decoder, Stream } from "@garmin/fitsdk";
import { altitudeRange, climb, distanceM, validPosition } from "./geo.ts";
import { ImportError, type ParsedActivity, type TrackPoint } from "./types.ts";

const SEMICIRCLE = 180 / 2 ** 31;
type Row = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const sum = (rows: Row[], key: string) => {
  const values = rows.map((r) => num(r[key])).filter((v) => v !== null);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
};

/** Renvoie null si le FIT est valide mais n'est pas une sortie (sommeil, réglages, parcours…). */
export function parseFit(bytes: Uint8Array): ParsedActivity | null {
  const stream = Stream.fromByteArray(Array.from(bytes));
  if (!Decoder.isFIT(stream)) throw new ImportError("Ce fichier n'est pas un FIT valide.");
  const { messages, errors } = new Decoder(stream).read({ mergeHeartRates: false });
  const m = messages as unknown as Record<string, Row[] | undefined>;
  const type = m.fileIdMesgs?.[0]?.type;
  if (type !== undefined && type !== "activity") return null;

  const track: TrackPoint[] = [];
  for (const r of m.recordMesgs ?? []) {
    const lat = num(r.positionLat), lon = num(r.positionLong);
    if (lat === null || lon === null || !validPosition(lat * SEMICIRCLE, lon * SEMICIRCLE)) continue;
    const time = r.timestamp instanceof Date ? Math.round(r.timestamp.getTime() / 1000) : null;
    track.push([lon * SEMICIRCLE, lat * SEMICIRCLE, num(r.enhancedAltitude) ?? num(r.altitude), time]);
  }

  const sessions = m.sessionMesgs ?? [];
  const first = sessions[0];
  const firstRecord = m.recordMesgs?.[0]?.timestamp;
  const startedAt = first?.startTime instanceof Date ? first.startTime : firstRecord instanceof Date ? firstRecord : null;
  if (!startedAt) throw new ImportError(errors.length ? "Le fichier FIT est abîmé." : "Le fichier FIT ne contient pas de date de départ.");

  const alts = track.flatMap((p) => (p[2] === null ? [] : [p[2]]));
  const computed = alts.length > 1 ? climb(alts) : null;
  const end = track.at(-1)?.[3];
  return {
    name: typeof first?.sportProfileName === "string" ? first.sportProfileName : null,
    sourceSport: first ? [first.sport, first.subSport].filter((s) => s !== undefined && s !== "generic").join(" ") || null : null,
    startedAt,
    durationS: sum(sessions, "totalElapsedTime") ?? (end ? end - startedAt.getTime() / 1000 : null),
    movingS: sum(sessions, "totalMovingTime") ?? sum(sessions, "totalTimerTime"),
    distanceM: sum(sessions, "totalDistance")
      ?? (track.length > 1 ? track.slice(1).reduce((d, p, i) => d + distanceM(track[i], p), 0) : null),
    ascentM: sum(sessions, "totalAscent") ?? computed?.ascentM ?? null,
    descentM: sum(sessions, "totalDescent") ?? computed?.descentM ?? null,
    ...altitudeRange(track),
    track,
    points: [],
  };
}
