import { ImportError } from "../import/types.ts";

const BASE = "https://personal.connectapi.garmin.com";
export type GarminActivity = Record<string, unknown> & { activityId: number };

/** API personnelle Garmin : la clé donne un jeton de 24 h, sans jeton de renouvellement. */
export class GarminClient {
  #token: Promise<string> | null = null;
  private readonly fetcher: typeof fetch;
  constructor(private readonly key: string, fetcher: typeof fetch = fetch, private readonly retryMs = 5000) {
    if (!key) throw new ImportError("GARMIN_API_KEY n'est pas définie.");
    this.fetcher = (...args) => fetcher(...args).catch((cause) => {
      throw new ImportError("Garmin est injoignable pour le moment.", { cause });
    });
  }

  async #login(): Promise<string> {
    const res = await this.fetcher(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, {
      method: "POST", headers: { Authorization: `ApiKey ${this.key}` }, signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 401 || res.status === 403) throw new ImportError("Garmin refuse la clé : elle est incomplète, expirée ou supprimée.");
    if (!res.ok) throw new ImportError(`Garmin n'a pas délivré de jeton (erreur ${res.status}).`);
    return (await res.text()).trim().replace(/^"|"$/g, "");
  }

  async #get(path: string): Promise<Response> {
    let renewed = false;
    for (let attempt = 0; ; attempt++) {
      const token = await (this.#token ??= this.#login());
      const res = await this.fetcher(BASE + path, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
      if (res.ok) return res;
      if (res.status === 401 && !renewed) { renewed = true; this.#token = null; continue; }
      if ((res.status === 429 || res.status >= 500) && attempt < 3) {
        const asked = Number(res.headers.get("retry-after")) * 1000;
        await new Promise((r) => setTimeout(r, Math.min(asked || this.retryMs * 2 ** attempt, 60_000)));
        continue;
      }
      throw new GarminHttpError(res.status);
    }
  }

  async list(start: number, limit: number): Promise<GarminActivity[]> {
    const res = await this.#get(`/activitylist-service/activities/search/activities?start=${start}&limit=${limit}`);
    const text = await res.text();
    const rows: unknown = text ? JSON.parse(text) : [];
    if (!Array.isArray(rows)) throw new ImportError("Garmin a renvoyé une liste de sorties dans un format inattendu.");
    return rows;
  }

  /** Archive ZIP contenant le fichier d'origine. */
  async download(id: number): Promise<Uint8Array> {
    return new Uint8Array(await (await this.#get(`/download-service/files/activity/${id}`)).arrayBuffer());
  }
}

export class GarminHttpError extends ImportError {
  constructor(readonly status: number) {
    super(status === 429 ? "Garmin limite les demandes pour le moment, relance plus tard." : `Garmin a répondu par une erreur ${status}.`);
  }
}
