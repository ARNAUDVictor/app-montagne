export const MAX_UPLOAD = 100 * 1024 * 1024;

/** Refuse, d'après les seuls en-têtes, un envoi venu d'un autre site, sans taille annoncée ou trop gros. */
export function refused(headers: Headers): { status: number; message: string } | null {
  const origin = headers.get("origin"), host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!origin || !host || !URL.canParse(origin) || new URL(origin).host !== host) return { status: 403, message: "Envoi refusé : il ne vient pas de ce site." };
  const length = headers.get("content-length");
  if (!length || !/^\d+$/.test(length)) return { status: 411, message: "Envoi refusé : sa taille n'est pas indiquée." };
  if (Number(length) > MAX_UPLOAD) return { status: 413, message: "Envoi trop gros : 100 Mo au plus à la fois." };
  return null;
}
