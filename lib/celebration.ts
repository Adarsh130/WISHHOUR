import { checked, db, deny } from "./db";
export async function lookup(slug: string, guest = false) {
  const d = db();
  const { data: p, error } = await d
    .from("pages")
    .select("*,bookings!inner(*)")
    .eq(guest ? "guest_slug" : "slug", slug)
    .eq("bookings.status", "confirmed")
    .eq("hidden", false)
    .maybeSingle();
  if (error) throw error;
  if (!p) deny(404, "Celebration unavailable.");
  return p;
}
export async function signed(path: string) {
  return checked(
    await db().storage.from("celebrations").createSignedUrl(path, 60),
  ).signedUrl;
}
export async function readShow(slug: string) {
  const p = await lookup(slug),
    b = p.bookings,
    now = Date.now(),
    start = Date.parse(b.starts_at),
    end = Date.parse(b.ends_at);
  const approved = p.status === "approved";
  const base = {
    now,
    start,
    end,
    name: approved ? p.name : "",
    age: approved ? p.age : null,
  };
  if (now < start) return { ...base, phase: "countdown" };
  if (!b.memory && now >= end + 7 * 86400000)
    deny(410, "The seven-day memory has ended.");
  const wishes = checked(
    await db()
      .from("wishes")
      .select("id,author,body")
      .eq("page", p.id)
      .eq("status", "approved")
      .order("id"),
  );
  const files = checked(
    await db()
      .from("media")
      .select("path,wish")
      .eq("page", p.id)
      .eq("status", "approved")
      .order("id"),
  ).filter((m) => !m.wish || wishes.some((w) => w.id === m.wish));
  const track =
    p.music_id &&
    checked(
      await db().from("music").select("active").eq("id", p.music_id).single(),
    ).active
      ? p.music_id
      : null;
  return {
    ...base,
    phase: now < end ? "live" : "memory",
    message: approved ? p.message : "",
    theme: approved ? p.theme : "cute",
    music: track,
    wishes,
    photos: await Promise.all(files.map((m) => signed(m.path))),
  };
}
