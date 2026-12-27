import assert from "node:assert/strict";
import { test } from "node:test";
import type { TrackPoint } from "../src/lib/import/types.ts";
import { samples, simplify, sketch } from "../src/lib/track.ts";

const straight: TrackPoint[] = Array.from({ length: 10_001 }, (_, i) => [6, 45 + i * 1e-5, 1000 + i / 10, i]);

test("fiche : moins de points, mais départ, arrivée et distance exacts", () => {
  const s = samples(straight, 100);
  assert.ok(s.length <= 101);
  assert.deepEqual([s[0].lat, s[0].dist, s.at(-1)!.lat, s.at(-1)!.dist], [45, 0, 45.1, 11120]);
  assert.deepEqual(samples([]), []);
});

test("carte générale : garde les virages, retire l'inutile, gère une boucle et un point seul", () => {
  assert.equal(simplify(straight).length, 2);
  const bend: TrackPoint[] = [...straight, [6.1, 45.1, null, null]];
  assert.deepEqual(simplify(bend), [[6, 45], [6, 45.1], [6.1, 45.1]]);
  assert.equal(simplify([[6, 45, 0, 0], [6.01, 45.01, 0, 0], [6, 45, 0, 0]]).length, 3);
  assert.deepEqual(simplify([[6, 45, 0, 0]]), [[6, 45]]);
});

test("le croquis d'une trace tient dans son carré, même pour un point seul", () => {
  const line = Array.from({ length: 500 }, (_, i): [number, number] => [6 + i / 1000, 45 + Math.sin(i / 40) / 10]);
  const xy = sketch(line).split(" ").map((p) => p.split(",").map(Number));
  assert.equal(xy.length, 48);
  assert.ok(xy.flat().every((n) => n >= 9 && n <= 55));
  assert.equal(sketch([[6, 45]]), "32.0,32.0");
  assert.equal(sketch([]), "");
});
