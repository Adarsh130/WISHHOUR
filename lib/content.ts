import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, checked, user, deny } from "./db";
import { lookup } from "./celebration";
export async function owned(id: string) {
  const u = await user();
  const p = checked(
    await db()
      .from("pages")
      .select("*,bookings!inner(*)")
      .eq("id", id)
      .eq("bookings.buyer", u.id)
      .eq("bookings.status", "confirmed")
      .maybeSingle(),
  );
  return p ?? deny(404, "Booking unavailable.");
}
function editable(p: { bookings: { starts_at: string } }) {
  if (Date.parse(p.bookings.starts_at) - Date.now() <= 7200000)
    deny(409, "Editing closes two hours before the celebration.");
}
export async function savePage(input: unknown) {
  const v = z
    .object({
      id: z.uuid(),
      name: z.string().trim().min(1).max(80),
      age: z.number().int().min(0).max(125).nullable(),
      message: z.string().trim().max(1600),
      theme: z.enum(["cute", "romantic", "funny", "royal"]),
      music_id: z.enum(["candlelight", "daydream"]).nullable(),
      consent: z.literal(true),
    })
    .parse(input);
  const p = await owned(v.id);
  editable(p);
  if (v.theme === "royal" && !p.bookings.premium)
    deny(403, "Royal requires the premium theme add-on.");
  if (v.music_id) {
    const track = checked(
      await db().from("music").select("active").eq("id", v.music_id).single(),
    );
    if (!track.active) deny(409, "Track unavailable.");
  }
  const { consent, id, ...fields } = v;
  checked(
    await db()
      .from("pages")
      .update({ ...fields, status: "pending", revision: randomUUID() })
      .eq("id", id),
  );
  return { ok: true };
}
export async function submitContent(req: Request) {
  const form = await req.formData();
  const guest = form.get("mode") === "guest";
  const token = z.uuid().parse(form.get("id"));
  const p = guest ? await lookup(token, true) : await owned(token);
  if (guest && Date.now() >= Date.parse(p.bookings.ends_at))
    deny(409, "Guest contributions have closed.");
  if (!guest) editable(p);
  if (form.get("consent") !== "true") deny(400, "Consent is required.");
  const image = form.get("photo");
  let bytes: Buffer | undefined;
  if (image instanceof File && image.size) {
    if (
      image.size > 2 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(image.type)
    )
      deny(400, "Choose a JPEG, PNG or WebP photo.");
    try {
      const source = sharp(Buffer.from(await image.arrayBuffer()), {
        limitInputPixels: 24000000,
      });
      const meta = await source.metadata();
      if (
        !["jpeg", "png", "webp"].includes(meta.format ?? "") ||
        (meta.pages ?? 1) > 1
      )
        throw Error();
      bytes = await source
        .rotate()
        .resize({
          width: 1600,
          height: 1600,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 78 })
        .toBuffer();
    } catch {
      deny(400, "This image could not be decoded.");
    }
  }
  if (!guest && !bytes) deny(400, "Choose a photo.");
  const fields = guest
    ? z
        .object({
          author: z.string().trim().min(1).max(80),
          body: z.string().trim().min(1).max(600),
        })
        .parse({ author: form.get("author"), body: form.get("body") })
    : null;
  const d = db(),
    path = p.id + "/" + randomUUID() + ".webp";
  if (bytes)
    checked(
      await d.storage
        .from("celebrations")
        .upload(path, bytes, { contentType: "image/webp" }),
    );
  try {
    checked(
      await d.rpc("submit_contribution", {
        p_page: p.id,
        p_guest: guest,
        p_author: fields?.author ?? null,
        p_body: fields?.body ?? null,
        p_path: bytes ? path : null,
      }),
    );
  } catch (err) {
    if (bytes) await d.storage.from("celebrations").remove([path]);
    throw err;
  }
  return { ok: true };
}
