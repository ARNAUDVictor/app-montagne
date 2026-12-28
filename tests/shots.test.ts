import assert from "node:assert/strict";
import { test } from "node:test";
import { compass, parseDetails, parseWeapon, rate, season, shotsOf, shotStats, signed, summary } from "../src/lib/shots.ts";

test("tir : distance, dénivelé, angle et direction", () => {
  // Un millième de degré de latitude fait 111,2 m.
  const up = shotStats({ lat: 45, lon: 6, altM: 1500 }, { lat: 45.001, lon: 6, altM: 1611.2 });
  assert.ok(Math.abs(up.distanceM - 111.2) < 0.1);
  assert.ok(Math.abs(up.lineM! - 157.3) < 0.1);
  assert.ok(Math.abs(up.angleDeg! - 45) < 0.1);
  assert.equal(compass(up.bearingDeg), "nord");
  const west = shotStats({ lat: 45, lon: 6, altM: 1500 }, { lat: 45, lon: 5.999, altM: 1490 });
  assert.equal(compass(west.bearingDeg), "ouest");
  assert.ok(Math.abs(west.distanceM - 78.6) < 0.1 && west.angleDeg! < 0);
});

test("tir sans altitude, ou deux points confondus", () => {
  const s = shotStats({ lat: 45, lon: 6, altM: null }, { lat: 45, lon: 6, altM: 10 });
  assert.deepEqual([s.distanceM, s.lineM, s.riseM, s.angleDeg], [0, null, null, null]);
});

test("écritures", () => {
  assert.deepEqual([12.4, -3.6, 0.2, -0.2].map(signed), ["+12", "−4", "0", "0"]);
  assert.deepEqual([0, 22, 23, 180, 337, 338, 359.9].map(compass), ["nord", "nord", "nord-est", "sud", "nord-ouest", "nord", "nord"]);
});

test("tirs et bilan : un par animal relié, un par point de tir seul", () => {
  const base = { lat: 45, lon: 6, altM: null, animal: null, shotFromId: null, hit: null, weapon: null, rounds: null };
  const shots = shotsOf([
    { ...base, id: 1, kind: "tir", weapon: "Tikka" }, { ...base, id: 2, kind: "tir", animal: "cerf_male", hit: true, weapon: "tikka", rounds: 3 },
    { ...base, id: 3, kind: "animal", lat: 45.001, shotFromId: 1, animal: "chamois_bouc", hit: false, rounds: 1 },
    { ...base, id: 4, kind: "animal", lat: 45.002, shotFromId: 1, animal: "chamois_bouc", weapon: "Sauer" },
    { ...base, id: 5, kind: "animal", animal: "cerf_faon" }, { ...base, id: 6, kind: "autre" },
  ]);
  assert.deepEqual(shots.map((s) => [s.id, s.animal, s.hit]), [[3, "chamois_bouc", false], [4, "chamois_bouc", null], [2, "cerf_male", true]]);
  const s = summary(shots);
  assert.deepEqual([s.shots, s.rounds, s.hits, s.judged, s.measured, rate(s)], [3, 4, 1, 2, 2, "50 %"]);
  assert.ok(Math.abs(s.averageM! - 166.8) < 0.1 && Math.abs(s.longestM! - 222.4) < 0.1);
  assert.deepEqual(s.byAnimal.map((a) => [a.key, a.shots]), [["chamois_bouc", 2], ["cerf_male", 1]]);
  assert.deepEqual(s.byWeapon.map((w) => [w.key, w.shots]), [["tikka", 2], ["sauer", 1]]);
  assert.deepEqual([summary([]).averageM, rate(summary([]))], [null, "–"]);
});

test("saisie d'un tir", () => {
  const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  const parse = (o: Record<string, string>) => parseDetails(form(o));
  assert.deepEqual(parse({ hit: "manque", rounds: "2" }), { hit: false, rounds: 2 });
  assert.deepEqual(parse({ hit: "", rounds: "" }), { hit: null, rounds: null });
  assert.deepEqual([{ weapon: "  Tikka   T3 " }, { weapon: " " }, {}, { weapon: "x".repeat(70) }].map((o) => parseWeapon(form(o as Record<string, string>))), ["Tikka T3", null, undefined, "x".repeat(64)]);
  for (const rounds of ["0", "100", "1.5", "abc"]) assert.throws(() => parse({ rounds }), /1 à 99/);
});

test("saison de chasse : du 1er juillet au 30 juin, à l'heure de Paris", () => {
  assert.deepEqual(["2026-06-30T21:59:00Z", "2026-06-30T22:00:00Z", "2027-01-10T08:00:00Z"].map((d) => season(new Date(d))), [2025, 2026, 2026]);
});
