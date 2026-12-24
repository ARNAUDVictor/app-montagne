// Demande un mot de passe et affiche les deux lignes à mettre dans .env.
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { hashPassword } from "../src/lib/auth.ts";

const silent = new Writable({ write: (_c, _e, done) => done() });
const ask = createInterface({ input: process.stdin, output: silent, terminal: process.stdin.isTTY });
process.stderr.write("Mot de passe (12 caractères au moins, rien ne s'affiche) : ");
const password = await ask.question("");
ask.close();
process.stderr.write("\n");
if (password.length < 12) { console.error("Trop court."); process.exit(1); }
console.log(`APP_PASSWORD_HASH=${await hashPassword(password)}\nSESSION_SECRET=${randomBytes(32).toString("hex")}`);
