import assert from "node:assert/strict";
import { test } from "node:test";
import { retry } from "../src/lib/start.ts";

test("démarrage : attend la base, puis renonce", async () => {
  let calls = 0;
  await retry(async () => { if (++calls < 3) throw new Error("base absente"); }, 5, 1);
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(retry(async () => { calls++; throw new Error("base absente"); }, 4, 1), /base absente/);
  assert.equal(calls, 4);
});
