import assert from "node:assert/strict";
import { test } from "node:test";
import { buckets, label, periodStart, shift, sum, type Outing } from "../src/lib/stats.ts";
import { ticks } from "../src/lib/ticks.ts";

const outing = (at: string, sport: Outing["sport"], distanceM: number | null = 1000): Outing => ({ startedAt: new Date(at), sport, distanceM, ascentM: 100, descentM: 80, durationS: 60 });

test("périodes à l'heure de Paris, semaines du lundi au dimanche", () => {
  // 23 h 30 UTC le 31 décembre : déjà le 1er janvier à Paris, un vendredi.
  const eve = new Date("2026-12-31T23:30:00Z");
  assert.deepEqual([periodStart(eve, "annee"), periodStart(eve, "mois"), periodStart(eve, "semaine")], ["2027-01-01", "2027-01-01", "2026-12-28"]);
  // Été : dimanche 22 h 30 UTC, déjà lundi à Paris.
  assert.equal(periodStart(new Date("2026-07-05T22:30:00Z"), "semaine"), "2026-07-06");
  assert.equal(periodStart(new Date("2026-07-05T21:30:00Z"), "semaine"), "2026-06-29");
});

test("décalages au passage de l'année et de l'heure d'été", () => {
  assert.equal(shift("2026-01-01", "mois", -1), "2025-12-01");
  assert.equal(shift("2026-03-23", "semaine", 1), "2026-03-30");
  assert.equal(shift("2026-01-01", "annee", -2), "2024-01-01");
});

test("totaux par période et par sport, périodes vides comprises", () => {
  const list = buckets([outing("2026-02-03T08:00:00Z", "rando"), outing("2026-02-20T08:00:00Z", "chasse", null), outing("2026-04-01T08:00:00Z", "rando"), outing("2025-01-01T08:00:00Z", "rando")], "mois", "2026-04-01", 3);
  assert.deepEqual(list.map((b) => [b.start, b.total.count, b.total.distanceM]), [["2026-02-01", 2, 1000], ["2026-03-01", 0, 0], ["2026-04-01", 1, 1000]]);
  assert.equal(list[0].bySport.chasse?.ascentM, 100);
  assert.equal(sum([]).total.count, 0);
});

test("le ski alpin compte partout sauf dans le dénivelé positif", () => {
  const { total, bySport } = sum([outing("2026-02-03T08:00:00Z", "ski_alpin"), outing("2026-02-04T08:00:00Z", "ski_rando")]);
  assert.deepEqual(total, { count: 2, distanceM: 2000, ascentM: 100, descentM: 160, durationS: 120 });
  assert.deepEqual([bySport.ski_alpin?.ascentM, bySport.ski_alpin?.descentM, bySport.ski_rando?.ascentM], [0, 80, 100]);
});

test("libellés et graduations", () => {
  assert.equal(label("2026-12-21", "semaine").long, "Semaine du 21 décembre 2026");
  assert.deepEqual(ticks(0, 40, 4), [0, 10, 20, 30, 40]);
  assert.deepEqual(ticks(0, 2, 4, 1), [0, 1, 2]);
});
