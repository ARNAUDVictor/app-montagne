import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { checkPassword, createSession, hashPassword, LoginLimiter, validSession } from "../src/lib/auth.ts";

const secret = "s".repeat(32);

test("mot de passe et session", async () => {
  const stored = await hashPassword("un-long-mot-de-passe-é");
  assert.ok(await checkPassword("un-long-mot-de-passe-e\u0301", stored));
  assert.ok(!(await checkPassword("autre", stored)));
  assert.ok(!(await checkPassword("", "")));
  const token = createSession(secret, stored, 0);
  assert.ok(validSession(token, secret, stored, 1));
  assert.ok(!validSession(token, secret, stored, 31 * 86_400_000), "expirée");
  assert.ok(!validSession(token, "x".repeat(32), stored, 1), "autre secret");
  assert.ok(!validSession(token, secret, await hashPassword("nouveau"), 1), "mot de passe changé");
  assert.ok(!validSession(token.replace(/^\d+/, "99999999999999"), secret, stored, 1), "date falsifiée");
  for (const bad of [undefined, "", ".", "1", "abc.def"]) assert.ok(!validSession(bad, secret, stored, 0));
});

test("essais limités par adresse", () => {
  const l = new LoginLimiter(2, 1000);
  assert.deepEqual([l.allow("a", 0), l.allow("a", 1), l.allow("a", 2), l.allow("b", 2), l.allow("a", 1001)], [true, true, false, true, true]);
});

test("chaque page et chaque route vérifie la connexion", () => {
  const files = readdirSync("src/app", { recursive: true }).map(String).filter((f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f) && !f.startsWith("connexion"));
  assert.ok(files.length >= 4);
  for (const f of files) assert.match(readFileSync(`src/app/${f}`, "utf8"), /await (requireLogin|isLoggedIn)\(\)/, f);
});
