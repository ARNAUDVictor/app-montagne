export type TrackPoint = [lon: number, lat: number, alt: number | null, epochS: number | null];

export type ParsedPoint = { name: string; lat: number; lon: number; altM: number | null; recordedAt: Date | null; note: string | null };

export type ParsedActivity = {
  name: string | null;
  sourceSport: string | null;
  startedAt: Date;
  durationS: number | null;
  movingS: number | null;
  distanceM: number | null;
  ascentM: number | null;
  descentM: number | null;
  minAltM: number | null;
  maxAltM: number | null;
  track: TrackPoint[];
  points: ParsedPoint[];
};

/** Erreur dont le message est destiné à l'utilisateur. */
export class ImportError extends Error {}
