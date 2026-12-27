import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { MAX_UPLOAD, refused } from "../src/lib/envoi.ts";
import { checkPassword, createSession, hashPassword, LoginLimiter, networks, readSession } from "../src/lib/auth.ts";

const secret = "s".repeat(32);

test("mot de passe et session", async () => {
  const stored = await hashPassword("un-long-mot-de-passe-é");
  assert.ok(await checkPassword("un-long-mot-de-passe-e\u0301", stored));
  assert.ok(!(await checkPassword("autre", stored)));
  assert.ok(!(await checkPassword("", "")));
  const { token, id } = createSession(secret, stored, 0);
  assert.equal(readSession(token, secret, stored, 1)?.id, id);
  assert.notEqual(createSession(secret, stored, 0).id, id);
  assert.ok(!readSession(token, secret, stored, 31 * 86_400_000), "expirée");
  assert.ok(!readSession(token, "x".repeat(32), stored, 1), "autre secret");
  assert.ok(!readSession(token, secret, await hashPassword("nouveau"), 1), "mot de passe changé");
  assert.ok(!readSession(token.replace(/^\d+/, "99999999999999"), secret, stored, 1), "date falsifiée");
  assert.ok(!readSession(token.replace(id, "0".repeat(32)), secret, stored, 1), "identifiant falsifié");
  for (const bad of [undefined, "", ".", "1", "abc.def", `${token}0`, `${token}.x`]) assert.ok(!readSession(bad, secret, stored, 0));
});

test("réseaux : IPv4, IPv6 et IPv4 écrite en IPv6", () => {
  const keys = (a: string) => networks(a).map((n) => n.key);
  assert.deepEqual(keys("203.0.113.5"), ["203.0.113.5"]);
  assert.deepEqual(keys("::ffff:203.0.113.5"), ["203.0.113.5"]);
  assert.deepEqual(keys("2001:db8:1:2:3:4:5:6"), ["2001:db8:1:2::/64", "2001:db8:1::/48"]);
  assert.deepEqual(keys("2001:DB8:1::9"), ["2001:db8:1:0::/64", "2001:db8:1::/48"]);
  assert.deepEqual(keys("fe80::1%eth0"), ["fe80:0:0:0::/64", "fe80:0:0::/48"]);
  assert.deepEqual(keys("local"), ["local"]);
});

test("essais limités en IPv6 : changer d'adresse ou de sous-réseau ne suffit pas", () => {
  const count = (address: (i: number) => string) => { const l = new LoginLimiter(); return Array.from({ length: 100 }, (_, i) => l.allow(address(i), 0)).filter(Boolean).length; };
  assert.equal(count((i) => `2001:db8:1:1::${i.toString(16)}`), 8);
  assert.equal(count((i) => `2001:db8:1:${i.toString(16)}::1`), 32);
});

test("essais limités par adresse", () => {
  const l = new LoginLimiter(2, 1000);
  assert.deepEqual([l.allow("a", 0), l.allow("a", 1), l.allow("a", 2), l.allow("b", 2), l.allow("a", 1001)], [true, true, false, true, true]);
});

test("chaque page et chaque route vérifie la connexion", () => {
  const files = readdirSync("src/app", { recursive: true }).map(String).filter((f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f) && !/^(connexion|sante)\//.test(f));
  assert.ok(files.length >= 4);
  for (const f of files) assert.match(readFileSync(`src/app/${f}`, "utf8"), /await (requireLogin|isLoggedIn)\(\)/, f);
});

test("envoi : autre site, taille absente ou trop grande refusés", () => {
  const status = (h: Record<string, string>) => refused(new Headers({ host: "a.fr", origin: "https://a.fr", "content-length": "10", ...h }))?.status;
  assert.equal(status({}), undefined);
  assert.equal(status({ host: "app:3000", "x-forwarded-host": "a.fr" }), undefined);
  for (const origin of ["https://b.fr", "https://a.fr.b.fr", "null", ""]) assert.equal(status({ origin }), 403, origin);
  for (const n of ["", "-1", "abc"]) assert.equal(status({ "content-length": n }), 411, n);
  assert.equal(status({ "content-length": String(MAX_UPLOAD + 1) }), 413);
});
