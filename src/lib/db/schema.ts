import { type AnyMySqlColumn, bigint, boolean, datetime, double, index, int, longtext, mysqlTable, text, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/** Dates en UTC, distances et altitudes en mètres, durées en secondes. */
export const activities = mysqlTable("activities", {
  id: int().autoincrement().primaryKey(),
  garminId: bigint("garmin_id", { mode: "number" }),
  fileHash: varchar("file_hash", { length: 64 }),
  name: varchar({ length: 255 }).notNull(),
  sport: varchar({ length: 32 }).notNull(),
  /** Sport d'origine, tel que donné par Garmin ou le fichier. */
  sourceSport: varchar("source_sport", { length: 64 }),
  startedAt: datetime("started_at", { mode: "date" }).notNull(),
  durationS: double("duration_s"),
  movingS: double("moving_s"),
  distanceM: double("distance_m"),
  ascentM: double("ascent_m"),
  descentM: double("descent_m"),
  minAltM: double("min_alt_m"),
  maxAltM: double("max_alt_m"),
}, (t) => [
  uniqueIndex("activities_garmin_id").on(t.garminId),
  uniqueIndex("activities_file_hash").on(t.fileHash),
  index("activities_started_at").on(t.startedAt),
]);

/** Trace à part, pour que les listes et statistiques n'aient pas à la charger. */
export const tracks = mysqlTable("tracks", {
  activityId: int("activity_id").primaryKey().references(() => activities.id, { onDelete: "cascade" }),
  /** JSON : [longitude, latitude, altitude | null, secondes epoch | null][] */
  points: longtext().notNull(),
  /** Même trace, allégée pour la carte de toutes les sorties : [longitude, latitude][] */
  overview: longtext().notNull(),
});

export const points = mysqlTable("points", {
  id: int().autoincrement().primaryKey(),
  activityId: int("activity_id").notNull().references(() => activities.id, { onDelete: "cascade" }),
  kind: varchar({ length: 16 }).notNull(),
  /** Animal visé ou vu, pour les sorties de chasse (voir animals.ts). */
  animal: varchar({ length: 32 }),
  /** Pour le point de l'animal : le point d'où il a été tiré. */
  shotFromId: int("shot_from_id").references((): AnyMySqlColumn => points.id, { onDelete: "set null" }),
  /** Le tir : sur le point de l'animal, ou sur le point de tir s'il n'a pas d'animal relié. */
  hit: boolean(),
  weapon: varchar({ length: 64 }),
  rounds: int(),
  name: varchar({ length: 255 }).notNull(),
  lat: double().notNull(),
  lon: double().notNull(),
  altM: double("alt_m"),
  recordedAt: datetime("recorded_at", { mode: "date" }),
  note: text(),
});

export const photos = mysqlTable("photos", {
  id: int().autoincrement().primaryKey(),
  activityId: int("activity_id").notNull().references(() => activities.id, { onDelete: "cascade" }),
  /** Facultatif : une photo est toujours liée à une sortie, et parfois à un de ses points. */
  pointId: int("point_id").references(() => points.id, { onDelete: "set null" }),
  fileKey: varchar("file_key", { length: 64 }).notNull(),
  originalName: varchar("original_name", { length: 255 }).notNull(),
  mime: varchar({ length: 32 }).notNull(),
  lat: double(),
  lon: double(),
});

/** Appareils connectés. Se déconnecter supprime la ligne, ce qui rend le cookie inutilisable. */
export const sessions = mysqlTable("sessions", {
  id: varchar({ length: 32 }).primaryKey(),
  expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
});

/** Une seule ligne : le résultat de la dernière synchronisation Garmin. */
export const syncStatus = mysqlTable("sync_status", {
  id: int().primaryKey(),
  lastRunAt: datetime("last_run_at", { mode: "date" }),
  lastOkAt: datetime("last_ok_at", { mode: "date" }),
  error: text(),
});
