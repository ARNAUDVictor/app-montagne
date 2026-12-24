import { unzipSync } from "fflate";
import { parseFit } from "./fit.ts";
import { parseGpx } from "./gpx.ts";
import { ImportError, type ParsedActivity } from "./types.ts";

export type InputFile = { name: string; bytes: Uint8Array };
const MAX_ENTRY = 100 * 1024 * 1024;
const MAX_TOTAL = 1024 * 1024 * 1024;
const ext = (name: string) => name.toLowerCase().split(".").pop() ?? "";

/** Déplie les ZIP, y compris ceux de l'export complet Garmin qui contient des ZIP dans un ZIP. */
export function* expand(file: InputFile, depth = 0): Generator<InputFile> {
  if (ext(file.name) !== "zip") { yield file; return; }
  if (depth > 2) return;
  let entries: Record<string, Uint8Array>;
  let total = 0;
  try {
    entries = unzipSync(file.bytes, {
      filter: (f) => {
        if (!["fit", "gpx", "tcx", "zip"].includes(ext(f.name))) return false;
        total += f.originalSize;
        if ((ext(f.name) !== "zip" && f.originalSize > MAX_ENTRY) || total > MAX_TOTAL) throw new ImportError("Cette archive ZIP est trop volumineuse.");
        return true;
      },
    });
  } catch (e) {
    throw e instanceof ImportError ? e : new ImportError("Cette archive ZIP est illisible.");
  }
  for (const [name, bytes] of Object.entries(entries)) yield* expand({ name, bytes }, depth + 1);
}

export function parseActivityFile(file: InputFile): ParsedActivity | null {
  switch (ext(file.name)) {
    case "fit": return parseFit(file.bytes);
    case "gpx": return parseGpx(file.bytes);
    default: throw new ImportError(`Format non pris en charge : .${ext(file.name)}`);
  }
}
