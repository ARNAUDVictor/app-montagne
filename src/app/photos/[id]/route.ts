import { readPhoto } from "@/lib/photos";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const photo = Number.isSafeInteger(id) ? await readPhoto(id, new URL(req.url).searchParams.has("original")) : null;
  if (!photo) return new Response("Photo introuvable", { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
