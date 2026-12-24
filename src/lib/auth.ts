import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
export const SESSION_DAYS = 30;

/** Format « sel:empreinte » en hexadécimal, sans caractère à échapper dans un fichier .env. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password.normalize("NFC"), salt, 32)).toString("hex")}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":").map((h) => Buffer.from(h, "hex"));
  if (salt?.length !== 16 || hash?.length !== 32) return false;
  return timingSafeEqual(await derive(password.normalize("NFC"), salt, 32), hash);
}

// L'empreinte du mot de passe entre dans la signature : en changer déconnecte tous les appareils.
const sign = (expires: string, secret: string, stored: string) => createHmac("sha256", secret).update(`${expires}\n${stored}`).digest();

export function createSession(secret: string, stored: string, now = Date.now()): string {
  const expires = String(now + SESSION_DAYS * 86_400_000);
  return `${expires}.${sign(expires, secret, stored).toString("hex")}`;
}

export function validSession(token: string | undefined, secret: string, stored: string, now = Date.now()): boolean {
  const [expires, mac] = (token ?? "").split(".");
  if (!/^\d+$/.test(expires) || !mac || Number(expires) <= now) return false;
  const given = Buffer.from(mac, "hex"), expected = sign(expires, secret, stored);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Au plus `max` essais par adresse et par fenêtre de temps. L'essai est compté avant la vérification. */
export class LoginLimiter {
  #tries = new Map<string, { count: number; until: number }>();
  constructor(private readonly max = 8, private readonly windowMs = 15 * 60_000) {}
  allow(who: string, now = Date.now()): boolean {
    for (const [k, v] of this.#tries) if (v.until <= now) this.#tries.delete(k);
    const t = this.#tries.get(who) ?? { count: 0, until: now + this.windowMs };
    t.count++;
    this.#tries.set(who, t);
    return t.count <= this.max;
  }
  reset(who: string) { this.#tries.delete(who); }
}
