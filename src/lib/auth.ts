import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { isIPv6 } from "node:net";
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
const sign = (payload: string, secret: string, stored: string) => createHmac("sha256", secret).update(`${payload}\n${stored}`).digest();

export type Session = { id: string; expiresAt: Date };

/** Le cookie contient « expiration.identifiant.signature ». */
export function createSession(secret: string, stored: string, now = Date.now()): Session & { token: string } {
  const id = randomBytes(16).toString("hex"), expires = now + SESSION_DAYS * 86_400_000;
  const payload = `${expires}.${id}`;
  return { id, expiresAt: new Date(expires), token: `${payload}.${sign(payload, secret, stored).toString("hex")}` };
}

/** Vérifie signature et date. Il reste à vérifier que la session n'a pas été fermée. */
export function readSession(token: string | undefined, secret: string, stored: string, now = Date.now()): Session | null {
  const [, expires, id, mac] = /^(\d{1,15})\.([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(token ?? "") ?? [];
  if (!mac || Number(expires) <= now) return null;
  return timingSafeEqual(Buffer.from(mac, "hex"), sign(`${expires}.${id}`, secret, stored)) ? { id, expiresAt: new Date(Number(expires)) } : null;
}

/** Réseaux auxquels compter un essai. En IPv6, un seul abonné dispose d'au moins un /64, souvent d'un /48. */
export function networks(address: string): { key: string; share: number }[] {
  if (!isIPv6(address)) return [{ key: address, share: 1 }];
  const [head, tail] = new URL(`http://[${address.split("%")[0]}]`).hostname.slice(1, -1).split("::").map((p) => (p ? p.split(":") : []));
  const groups = tail ? [...head, ...Array<string>(8 - head.length - tail.length).fill("0"), ...tail] : head;
  // IPv4 écrite en IPv6 (::ffff:a.b.c.d) : c'est l'adresse IPv4 qui compte.
  if (groups.slice(0, 5).every((g) => g === "0") && groups[5] === "ffff") {
    return [{ key: groups.slice(6).flatMap((g) => { const n = parseInt(g, 16); return [n >> 8, n & 255]; }).join("."), share: 1 }];
  }
  return [{ key: `${groups.slice(0, 4).join(":")}::/64`, share: 1 }, { key: `${groups.slice(0, 3).join(":")}::/48`, share: 4 }];
}

/** Au plus `max` essais par réseau et par fenêtre de temps. L'essai est compté avant la vérification. */
export class LoginLimiter {
  #tries = new Map<string, { count: number; until: number }>();
  constructor(private readonly max = 8, private readonly windowMs = 15 * 60_000) {}
  allow(address: string, now = Date.now()): boolean {
    for (const [k, v] of this.#tries) if (v.until <= now) this.#tries.delete(k);
    // Du plus étroit au plus large : un essai déjà refusé ne pénalise pas les voisins.
    return networks(address).every(({ key, share }) => {
      const t = this.#tries.get(key) ?? { count: 0, until: now + this.windowMs };
      t.count++;
      this.#tries.set(key, t);
      return t.count <= this.max * share;
    });
  }
  reset(address: string) { for (const { key } of networks(address)) this.#tries.delete(key); }
}
