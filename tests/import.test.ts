import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { Encoder, Profile } from "@garmin/fitsdk";
import { eq, sql } from "drizzle-orm";
import { strToU8, zipSync } from "fflate";
import sharp from "sharp";
import { animalIcon, ANIMALS, isAnimal, type Animal } from "../src/lib/animals.ts";
import { db, pool } from "../src/lib/db/index.ts";
import { activities, photos, points, tracks } from "../src/lib/db/schema.ts";
import { GarminClient } from "../src/lib/garmin/client.ts";
import { syncGarmin } from "../src/lib/garmin/sync.ts";
import { groundAltitude } from "../src/lib/elevation.ts";
import { parseFit } from "../src/lib/import/fit.ts";
import { climb } from "../src/lib/import/geo.ts";
import { parseGpx, parseGpxPoints } from "../src/lib/import/gpx.ts";
import { addPoints, createPoint, deletePoint, importFiles, setPoint, setShot } from "../src/lib/import/save.ts";
import { addPhoto, linkPhoto, readPhoto } from "../src/lib/photos.ts";
import { toSport } from "../src/lib/sports.ts";
import { receivePoints } from "../src/lib/uploads.ts";

const START = new Date("2026-02-14T07:30:00Z");
const semi = (deg: number) => Math.round((deg * 2 ** 31) / 180);

function fit(start = START, type = "activity", sport = "alpineSkiing", subSport = "backcountry"): Uint8Array {
  const e = new Encoder();
  const M = Profile.MesgNum as unknown as Record<string, number>;
  const write = (n: number, m: object) => e.onMesg(n as never, m as never);
  write(M.FILE_ID, { type, manufacturer: "development", product: 0, timeCreated: start, serialNumber: 1 });
  for (let i = 0; i < 10; i++) write(M.RECORD, {
    timestamp: new Date(start.getTime() + i * 60_000), positionLat: semi(45.1 + i * 0.001), positionLong: semi(6.4), altitude: 1500 + i * 50,
  });
  write(M.SESSION, { timestamp: new Date(start.getTime() + 540_000), startTime: start, sport, subSport, totalElapsedTime: 540, totalTimerTime: 500, totalDistance: 1000.75, totalAscent: 450, totalDescent: 0 });
  return e.close();
}
const gpx = (body: string) => strToU8(`<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1">${body}</gpx>`);
const wpts = gpx(`<wpt lat="45.12" lon="6.41"><ele>1800</ele><time>2026-02-14T08:00:00Z</time><name>Tir &amp; 1</name><desc>Vent faible</desc></wpt><wpt lat="45.13" lon="6.42"/>`);
const trk = gpx(`<trk><name>Tour du lac</name><type>hiking</type><trkseg><trkpt lat="45" lon="6"><ele>1000</ele><time>2026-07-01T06:00:00Z</time></trkpt><trkpt lat="45.01" lon="6"><ele>1100</ele><time>2026-07-01T07:00:00Z</time></trkpt></trkseg></trk>`);

const CASES: Record<string, string> = {
  backcountry_skiing: "ski_rando", backcountry_snowboarding: "ski_rando", hiking: "rando", "hiking trail": "rando", "hunting huntingWithDogs": "chasse",
  trail_running: "trail", "running trail": "trail", Trail: "trail",
  running: "course", treadmill_running: "course", "running street": "course", ultra_run: "course", "Course à pied": "course", "Course a pied": "course",
  snow_shoe: "raquettes", snowshoeing: "raquettes", resort_skiing: "ski_alpin", resort_skiing_snowboarding_ws: "ski_alpin", alpineSkiing: "ski_alpin", "alpineSkiing resort": "ski_alpin",
  cycling: "velo", mountain_biking: "velo", "cycling mountain": "velo", e_bike_fitness: "velo", eBiking: "velo", virtual_ride: "velo", VTT: "velo",
  motorcycling: "autre", "transition bikeToRunTransition": "autre", cross_country_skiing_ws: "autre", mountaineering: "autre", walking: "autre", horseback_riding: "autre", "": "autre",
};

const wipe = async () => { await db().delete(activities); await rm(process.env.DATA_DIR!, { recursive: true, force: true }); };
before(() => assert.match(process.env.DATABASE_URL!, /_test$/, "les tests vident la base : elle doit finir par _test"));
beforeEach(wipe);
after(async () => { await wipe(); await pool().end(); });

test("FIT : trace, altitudes et résumé", () => {
  const a = parseFit(fit())!;
  assert.equal(a.startedAt.toISOString(), START.toISOString());
  assert.equal(a.track.length, 10);
  assert.ok(Math.abs(a.track[9][1] - 45.109) < 1e-6);
  assert.deepEqual([a.minAltM, a.maxAltM, a.ascentM, a.distanceM, a.durationS], [1500, 1950, 450, 1000.75, 540]);
  assert.equal(toSport(a.sourceSport), "ski_rando");
});

test("FIT qui n'est pas une sortie, et fichier abîmé", () => {
  assert.equal(parseFit(fit(START, "course")), null);
  assert.throws(() => parseFit(strToU8("bonjour")), /FIT valide/);
});

test("sports reconnus", () => {
  for (const [raw, sport] of Object.entries(CASES)) assert.equal(toSport(raw), sport, raw);
});

test("migration : reclasse les sorties « autre » comme un nouvel import, sans toucher aux sports choisis", async () => {
  const row = (sourceSport: string | null, sport: string, i: number) => ({ name: "x", sport, sourceSport, startedAt: new Date(START.getTime() + i * 3_600_000) });
  const raws = Object.keys(CASES);
  await db().insert(activities).values([
    ...raws.map((raw, i) => row(raw, "autre", i)), row(null, "autre", 1000), row("trail_running", "chasse", 1001), row("cycling", "rando", 1002),
  ]);
  await db().execute(sql.raw(await readFile("drizzle/0003_nouveaux_sports.sql", "utf8")));
  const got = (await db().select().from(activities).orderBy(activities.startedAt)).map((a) => a.sport);
  // Un sport déjà reconnu avant et rangé dans « autre » l'a été à la main.
  const old = new Set(["rando", "ski_rando", "chasse"]);
  assert.deepEqual(got, [...raws.map((raw) => old.has(CASES[raw]) ? "autre" : CASES[raw]), "autre", "chasse", "rando"]);
});

test("dénivelé : le bruit ne compte pas", () => assert.deepEqual(climb([100, 102, 99, 101, 110, 100]), { ascentM: 10, descentM: 10 }));

test("GPX : trace, points et erreurs", () => {
  const a = parseGpx(trk);
  assert.equal(a.name, "Tour du lac");
  assert.equal(a.durationS, 3600);
  assert.ok(Math.abs(a.distanceM! - 1112) < 1);
  const p = parseGpxPoints(wpts);
  assert.deepEqual([p.length, p[0].name, p[0].altM, p[0].note, p[1].name], [2, "Tir & 1", 1800, "Vent faible", "Point 2"]);
  assert.throws(() => parseGpx(wpts), /ne contient que des points/);
  assert.throws(() => parseGpxPoints(trk), /aucun point/);
  assert.throws(() => parseGpx(strToU8("<gpx><trk>")), /illisible/);
});

test("import : ZIP imbriqué, doublons, fichier fautif sans bloquer les autres", async () => {
  const inner = zipSync({ "1.fit": fit(), "sommeil.fit": fit(START, "monitoringB") });
  const zip = { name: "export.zip", bytes: zipSync({ "a/inner.zip": inner, "lac.gpx": trk, "lisezmoi.txt": strToU8("x"), "casse.fit": strToU8("x") }) };
  const first = await importFiles([zip]);
  assert.deepEqual([first.created, first.known, first.ignored, first.errors.length], [2, 0, 1, 1]);
  assert.equal((await importFiles([zip])).known, 2);
  assert.equal((await db().select().from(activities)).length, 2);
  assert.equal((await db().select().from(tracks)).length, 2);
});

test("points et photos rattachés à une sortie", async () => {
  await importFiles([{ name: "a.fit", bytes: fit() }, { name: "b.gpx", bytes: trk }]);
  const [a, b] = await db().select().from(activities).orderBy(activities.id);
  await db().update(activities).set({ sport: "chasse" }).where(eq(activities.id, a.id));
  assert.equal(await addPoints(a.id, parseGpxPoints(wpts), "tir"), 2);
  assert.equal(await addPoints(a.id, parseGpxPoints(wpts), "tir"), 0);
  const [p] = await db().select().from(points).orderBy(points.id);
  assert.equal(p.recordedAt!.toISOString(), "2026-02-14T08:00:00.000Z");

  const jpg = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: "#468" } }).jpeg().toBuffer();
  const id = await addPhoto(a.id, null, "vue.jpg", jpg);
  await linkPhoto(id, p.id);
  assert.equal((await db().select().from(photos))[0].pointId, p.id);
  assert.deepEqual(Buffer.from((await readPhoto(id, true))!.bytes), jpg);
  assert.equal((await sharp((await readPhoto(id, false))!.bytes).metadata()).width, 1600);
  await assert.rejects(addPhoto(b.id, p.id, "x.jpg", jpg), /n'appartient pas/);
  await assert.rejects(addPhoto(a.id, null, "x.jpg", strToU8("non")), /non reconnue/);
});

test("points de tir réservés aux sorties de chasse", async () => {
  await importFiles([{ name: "a.fit", bytes: fit() }]);
  const [a] = await db().select().from(activities);
  const setSport = (sport: string) => db().update(activities).set({ sport }).where(eq(activities.id, a.id));
  const kinds = async () => (await db().select().from(points).orderBy(points.id)).map((p) => p.kind);
  await assert.rejects(addPoints(a.id, parseGpxPoints(wpts), "tir"), /réservés aux sorties de chasse/);
  assert.equal(await addPoints(a.id, parseGpxPoints(wpts), "autre"), 2);
  const [p, q] = await db().select().from(points).orderBy(points.id);
  await assert.rejects(setPoint(p.id, "tir", null), /réservés aux sorties de chasse/);
  assert.deepEqual(await kinds(), ["autre", "autre"]);

  await setSport("chasse");
  await setPoint(p.id, "tir", null);
  assert.deepEqual(await kinds(), ["tir", "autre"]);

  // Changer de sport ne perd pas les points déjà enregistrés, mais n'en permet pas de nouveaux.
  await setSport("rando");
  await setPoint(p.id, "tir", null);
  await assert.rejects(setPoint(q.id, "tir", null), /réservés/);
  assert.deepEqual(await kinds(), ["tir", "autre"]);
  await setPoint(p.id, "autre", null);
  assert.deepEqual(await kinds(), ["autre", "autre"]);
  await assert.rejects(setPoint(999_999, "autre", null), /n'existe plus/);
});

test("animal d'un point : réservé à la chasse, conservé si le sport change", async () => {
  await importFiles([{ name: "a.fit", bytes: fit() }]);
  const [a] = await db().select().from(activities);
  const setSport = (sport: string) => db().update(activities).set({ sport }).where(eq(activities.id, a.id));
  const animals = async () => (await db().select().from(points).orderBy(points.id)).map((p) => p.animal);
  await assert.rejects(addPoints(a.id, parseGpxPoints(wpts), "autre", "cerf_male"), /que sur une sortie de chasse/);
  await setSport("chasse");
  await addPoints(a.id, parseGpxPoints(wpts), "autre", "cerf_male");
  const [p, q] = await db().select().from(points).orderBy(points.id);
  await setPoint(p.id, "animal", "sanglier_marcassin");
  await setPoint(q.id, "autre", null);
  assert.deepEqual(await animals(), ["sanglier_marcassin", null]);
  await setSport("rando");
  await setPoint(p.id, "autre", "sanglier_marcassin");
  await assert.rejects(setPoint(q.id, "autre", "cerf_faon"), /que sur une sortie de chasse/);
  assert.deepEqual(await animals(), ["sanglier_marcassin", null]);
});

test("tir : relié au point de l'animal, automatiquement s'il est seul", async () => {
  await importFiles([{ name: "a.fit", bytes: fit() }, { name: "b.gpx", bytes: trk }]);
  const [a, b] = await db().select().from(activities).orderBy(activities.id);
  await db().update(activities).set({ sport: "chasse" });
  const at = (name: string) => [{ name, lat: 45, lon: 6, altM: null, recordedAt: null, note: null }];
  const from = async () => Object.fromEntries((await db().select().from(points)).map((p) => [p.name, p.shotFromId]));
  const id = async (name: string) => (await db().select().from(points).where(eq(points.name, name)))[0].id;
  await addPoints(a.id, at("cerf"), "animal", "cerf_male");
  assert.equal((await from()).cerf, null);
  await addPoints(a.id, at("tir1"), "tir");
  const tir1 = await id("tir1"), cerf = await id("cerf");
  assert.equal((await from()).cerf, tir1);

  // Avec plusieurs tirs, c'est à l'utilisateur de choisir ; un tir d'une autre sortie est refusé.
  await addPoints(a.id, at("tir2"), "tir");
  await addPoints(a.id, at("laie"), "animal");
  await addPoints(b.id, at("ailleurs"), "tir");
  assert.equal((await from()).laie, null);
  const laie = await id("laie"), tir2 = await id("tir2");
  await setPoint(laie, "animal", null, tir2);
  await assert.rejects(setPoint(laie, "animal", null, await id("ailleurs")), /n'existe plus dans cette sortie/);
  await assert.rejects(setPoint(laie, "animal", null, cerf), /n'existe plus dans cette sortie/);
  await setPoint(laie, "animal", "sanglier_laie");
  assert.deepEqual([(await from()).cerf, (await from()).laie], [tir1, tir2]);

  // Ce qui a été saisi sur un point de tir suit l'animal qu'on lui relie ensuite.
  await addPoints(a.id, at("tir3"), "tir");
  const tir3 = await id("tir3"), details = async (name: string) => { const [p] = await db().select().from(points).where(eq(points.name, name)); return [p.hit, p.weapon, p.rounds]; };
  await setShot(tir3, { hit: false, rounds: 2 });
  await setPoint(tir3, "tir", null, undefined, "Tikka");
  await setPoint(cerf, "animal", "cerf_male", tir3);
  assert.deepEqual([await details("cerf"), await details("tir3")], [[false, null, 2], [null, "Tikka", null]]);
  await setPoint(cerf, "animal", "cerf_male", tir1);
  assert.deepEqual([await details("cerf"), await details("tir1")], [[false, null, 2], [null, null, null]]);
  await setPoint(tir3, "autre", null);
  assert.deepEqual(await details("tir3"), [null, null, null]);
  await assert.rejects(setShot(tir3, { hit: true, rounds: null }), /n'existe plus/);

  // Un point qui n'est plus un tir n'est plus relié à rien.
  await setPoint(tir2, "autre", null);
  assert.equal((await from()).laie, null);
});

test("point posé sur la carte : nom, altitude, tir relié, suppression", async () => {
  await importFiles([{ name: "a.fit", bytes: fit() }]);
  const [a] = await db().select().from(activities);
  const at = { lat: 45.1, lon: 6.4, altM: 1500, name: " ", animal: null };
  const all = () => db().select().from(points).orderBy(points.id);
  await assert.rejects(createPoint(a.id, { ...at, kind: "tir" }), /réservés/);
  await assert.rejects(createPoint(a.id, { ...at, lat: NaN, kind: "autre" }), /Touche d'abord/);
  await db().update(activities).set({ sport: "chasse" });
  await createPoint(a.id, { ...at, kind: "tir" });
  await createPoint(a.id, { ...at, kind: "tir", name: "Mirador", weapon: "Tikka" });
  await createPoint(a.id, { ...at, kind: "tir" });
  const [t1, t2, t3] = await all();
  assert.deepEqual([t1.name, t2.name, t3.name], ["Tir 1", "Mirador", "Tir 2"]);
  await setShot(t2.id, { hit: true, rounds: 1 });
  await createPoint(a.id, { ...at, kind: "animal", animal: "cerf_male", shotFromId: t2.id });
  await assert.rejects(createPoint(a.id, { ...at, kind: "animal", shotFromId: 999_999 }), /n'existe plus/);
  let animal = (await all())[3];
  assert.deepEqual([animal.name, animal.shotFromId, animal.hit, animal.weapon], ["Animal 1", t2.id, true, null]);

  const jpg = await sharp({ create: { width: 20, height: 10, channels: 3, background: "#468" } }).jpeg().toBuffer();
  await addPhoto(a.id, t2.id, "vue.jpg", jpg);
  await deletePoint(t2.id);
  animal = (await all())[2];
  assert.deepEqual([(await all()).length, animal.shotFromId, (await db().select().from(photos))[0].pointId], [3, null, null]);
});

test("altitude de l'IGN : absente ou en panne, le point reste possible", async () => {
  const reply = (r: () => Response) => (async () => r()) as unknown as typeof fetch;
  assert.equal(await groundAltitude(45, 6, reply(() => Response.json({ elevations: [2438.42] }))), 2438.42);
  assert.equal(await groundAltitude(45, -30, reply(() => Response.json({ elevations: [-99999] }))), null);
  assert.equal(await groundAltitude(45, 6, reply(() => new Response("", { status: 503 }))), null);
  assert.equal(await groundAltitude(45, 6, reply(() => { throw new Error("réseau"); })), null);
});

test("envoi de points : animal vérifié, arme pour les tirs", async () => {
  await importFiles([{ name: "a.fit", bytes: fit() }]);
  const [a] = await db().select().from(activities);
  await db().update(activities).set({ sport: "chasse" });
  const send = (animal: string, kind = "animal") => {
    const form = new FormData();
    form.set("kind", kind); form.set("animal", animal); form.set("weapon", " Tikka  T3 "); form.set("files", new File([wpts as BlobPart], "p.gpx"));
    return receivePoints(a.id, form);
  };
  await assert.rejects(send("../dragon"), /Animal inconnu/);
  assert.equal((await send("chamois_chevre")).message, "2 points ajoutés.");
  assert.deepEqual((await db().select().from(points)).map((p) => [p.animal, p.weapon]), [["chamois_chevre", null], ["chamois_chevre", null]]);
  await db().delete(points);
  await send("", "tir");
  assert.deepEqual((await db().select().from(points)).map((p) => [p.animal, p.weapon]), [[null, "Tikka T3"], [null, "Tikka T3"]]);
});

test("chaque animal a son dessin, avec ou sans type", async () => {
  assert.equal(Object.keys(ANIMALS).length, 20);
  assert.deepEqual([ANIMALS.cerf, ANIMALS.cerf_biche, isAnimal("cerf_bouc"), isAnimal("biche")], ["Cerf", "Cerf, biche", false, false]);
  for (const a of Object.keys(ANIMALS) as Animal[]) assert.match(await readFile(`public${animalIcon(a)}`, "utf8"), /^<svg /);
});

test("point de tir : une arme et pas d'animal", async () => {
  await importFiles([{ name: "a.fit", bytes: fit() }]);
  await db().update(activities).set({ sport: "chasse" });
  const [a] = await db().select().from(activities), at = { lat: 45.1, lon: 6.4, altM: null, name: "" };
  const all = async () => (await db().select().from(points).orderBy(points.id)).map((p) => [p.kind, p.animal, p.weapon]);
  await addPoints(a.id, parseGpxPoints(wpts), "tir", "cerf_male", "Tikka");
  await createPoint(a.id, { ...at, kind: "tir", animal: "cerf_male", weapon: "Sauer" });
  await createPoint(a.id, { ...at, kind: "animal", animal: "cerf_male", weapon: "Sauer" });
  assert.deepEqual(await all(), [["tir", null, "Tikka"], ["tir", null, "Tikka"], ["tir", null, "Sauer"], ["animal", "cerf_male", null]]);

  const [t1, t2, t3, beast] = (await db().select().from(points).orderBy(points.id)).map((p) => p.id);
  await setPoint(t1, "tir", "cerf_male", undefined, null);
  await setPoint(t2, "tir", null);
  await setPoint(t3, "animal", "cerf_biche", t1);
  await setPoint(beast, "tir", "cerf_male", undefined, "Merkel");
  assert.deepEqual(await all(), [["tir", null, null], ["tir", null, "Tikka"], ["animal", "cerf_biche", null], ["tir", null, "Merkel"]]);
  await assert.rejects(setPoint(t1, "animal", null, t1), /lui-même/);

  // Saisie d'avant : l'animal du point de tir reste, l'arme de l'animal cède à la nouvelle.
  await db().update(points).set({ animal: "cerf_male" }).where(eq(points.id, t1));
  await db().update(points).set({ weapon: "Ancienne" }).where(eq(points.id, t3));
  await setPoint(t1, "tir", null, undefined, "Tikka");
  assert.deepEqual(await all(), [["tir", "cerf_male", "Tikka"], ["tir", null, "Tikka"], ["animal", "cerf_biche", null], ["tir", null, "Merkel"]]);
});

test("migration : l'arme passe de l'animal au point de tir, sans rien perdre", async () => {
  const [{ id }] = await db().insert(activities).values({ name: "x", sport: "chasse", startedAt: START }).$returningId();
  const add = async (kind: string, weapon: string | null, shotFromId: number | null = null) => (await db().insert(points).values({ activityId: id, kind, weapon, shotFromId, name: "p", lat: 45, lon: 6 }).$returningId())[0].id;
  const t1 = await add("tir", null), t2 = await add("tir", "Sauer");
  await add("tir", "Seule");
  await add("animal", "Tikka", t1); await add("animal", "Tikka", t1); await add("animal", null, t1);
  await add("animal", "Merkel", t2); await add("animal", "Libre");
  const parts = (await readFile("drizzle/0006_arme_au_point_de_tir.sql", "utf8")).split("--> statement-breakpoint");
  for (let i = 0; i < 2; i++) {
    for (const part of parts) await db().execute(sql.raw(part));
    assert.deepEqual((await db().select().from(points).orderBy(points.id)).map((p) => p.weapon), ["Tikka", "Sauer", "Seule", null, null, null, "Merkel", "Libre"]);
  }
});

test("migration : mâle, femelle et petit gardent leur sens", async () => {
  const [{ id }] = await db().insert(activities).values({ name: "x", sport: "chasse", startedAt: START }).$returningId();
  const old = ["chamois", "cerf", "chevreuil", "sanglier"].flatMap((s) => ["male", "femelle", "petit"].map((k) => `${s}_${k}`));
  await db().insert(points).values([...old, null].map((animal) => ({ activityId: id, kind: "animal", animal, name: "p", lat: 45, lon: 6 })));
  const sqlText = await readFile("drizzle/0005_types_d_animaux.sql", "utf8");
  const run = async () => { await db().execute(sql.raw(sqlText)); return (await db().select().from(points).orderBy(points.id)).map((p) => p.animal); };
  const expected = ["chamois_bouc", "chamois_chevre", "chamois_cabri", "cerf_male", "cerf_biche", "cerf_faon", "chevreuil_brocard", "chevreuil_chevrette", "chevreuil_chevrillard", "sanglier_male", "sanglier_laie", "sanglier_marcassin", null];
  assert.deepEqual(await run(), expected);
  assert.deepEqual(await run(), expected);
  assert.ok(expected.every((a) => a === null || isAnimal(a)));
});

test("Garmin : pagination, jeton expiré, limite de débit, doublon et reprise après échec", async () => {
  await importFiles([{ name: "deja.fit", bytes: fit() }]);
  const later = new Date("2026-03-01T08:00:00Z");
  const summary = (activityId: number, startTimeGMT: string, typeKey: string) => ({ activityId, activityName: `Sortie ${activityId}`, startTimeGMT, activityType: { typeKey }, duration: 60, distance: 5 });
  const all = [summary(3, "2026-03-02 08:00:00", "hiking"), summary(2, "2026-03-01 08:00:00", "hunting"), summary(1, "2026-02-14 07:30:00", "backcountry_skiing")];
  let logins = 0, limited = false, broken = true;
  const fake = (async (input: string, init: RequestInit) => {
    const url = new URL(input), auth = new Headers(init.headers).get("authorization");
    if (url.pathname.endsWith("/token")) { assert.equal(auth, "ApiKey cle"); return new Response(`jwt${++logins}`); }
    if (auth === "Bearer jwt1") return new Response("", { status: 401 });
    if (!limited) { limited = true; return new Response("", { status: 429 }); }
    if (url.pathname.includes("search")) { const s = Number(url.searchParams.get("start")); return Response.json(all.slice(s, s + Number(url.searchParams.get("limit")))); }
    const id = url.pathname.split("/").pop();
    if (id === "3") return new Response("", { status: 404 });
    if (id === "2" && broken) return new Response(strToU8("pas un zip"));
    return new Response(zipSync({ [`${id}.fit`]: fit(id === "1" ? START : later) }) as BodyInit);
  }) as unknown as typeof fetch;

  const opts = { pageSize: 2, pauseMs: 0 };
  const first = await syncGarmin(new GarminClient("cle", fake, 1), opts);
  assert.deepEqual([first.listed, first.created, first.linked, first.withoutTrack, first.errors.length], [3, 1, 1, 1, 1]);
  assert.equal(first.oldest!.toISOString(), START.toISOString());
  assert.equal(logins, 2);
  broken = false;
  const second = await syncGarmin(new GarminClient("cle", fake, 1), opts);
  assert.deepEqual([second.created, second.linked, second.errors.length], [1, 0, 0]);
  const [hunt] = await db().select().from(activities).where(eq(activities.garminId, 2));
  assert.deepEqual([hunt.sport, hunt.name], ["chasse", "Sortie 2"]);
  assert.equal((await db().select().from(activities)).length, 3);
});
