import { z, ZodError } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { admin, checked, db, deny, hasAdminAccess, HttpError, session, user } from "@/lib/db";
import { owned, savePage, submitContent } from "@/lib/content";
import { lookup, readShow, signed } from "@/lib/celebration";
import { demoCheckout, istDay } from "@/lib/common";
import { order, processRefund } from "@/lib/payment";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ action: string }> };
async function limit(req: Request, action: string, max: number) {
  const ip =
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0] ?? "local";
  const key = createHash("sha256")
    .update(action + ":" + ip)
    .digest("hex");
  if (!checked(await db().rpc("throttle", { p_key: key, p_max: max })))
    throw new HttpError(429, "Too many requests. Please try again later.", 3600 - (Math.floor(Date.now()/1000) % 3600));
}
async function read(action: string, url: URL) {
  const id = url.searchParams.get("id") ?? "";
  if (action === "calendar") {
    const day = z.iso.date().parse(url.searchParams.get("day"));
    const today = istDay();
    const lastDay = new Date(Date.parse(today + "T12:00:00Z") + 29 * 86400000)
      .toISOString()
      .slice(0, 10);
    if (day < today || day > lastDay)
      deny(400, "Choose a date within the next 30 days.");
    const start = Date.parse(day + "T00:00:00+05:30");
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL)
      return {
        pricing: { base: 49900, weekend_multiplier: 1.25 },
        busy: [],
        blocked: [],
        now: Date.now(),
        preview: true,
      };
    const d = db();
    const [settings, busy, blocked] = await Promise.all([
      d
        .from("settings")
        .select("key,value")
        .in("key", ["booking_base_price_paise", "weekend_multiplier"]),
      d
        .from("bookings")
        .select("starts_at,ends_at,status,expires_at")
        .lt("starts_at", new Date(start + 86400000).toISOString())
        .gt("ends_at", new Date(start).toISOString())
        .or(
          "status.eq.confirmed,and(status.eq.held,expires_at.gt." +
            new Date().toISOString() +
            ")",
        ),
      d
        .from("slots")
        .select("starts_at")
        .eq("is_blocked", true)
        .gte("starts_at", new Date(start).toISOString())
        .lt("starts_at", new Date(start + 86400000).toISOString()),
    ]);
    const configured = new Map(
      checked(settings).map(({ key, value }) => [key, value]),
    );
    const base = z.number().int().positive().safeParse(
      configured.get("booking_base_price_paise"),
    );
    const weekendMultiplier = z.number().min(0.01).max(10).safeParse(
      configured.get("weekend_multiplier"),
    );
    if (!base.success || !weekendMultiplier.success)
      throw new Error("Booking price settings are missing or invalid.");
    return {
      pricing: { base: base.data, weekend_multiplier: weekendMultiplier.data },
      busy: checked(busy).map(({ starts_at, ends_at, status }) => ({
        status,
        starts_at,
        ends_at,
      })),
      blocked: checked(blocked).map(({ starts_at }) => starts_at),
      now: Date.now(),
      preview: false,
    };
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY)
    deny(503, "Connect Supabase in .env.local to use accounts and bookings.");
  if (action === "show") return readShow(z.uuid().parse(id));
  if (action === "guest") {
    const p = await lookup(z.uuid().parse(id), true);
    return {
      name: p.status === "approved" ? p.name : "",
      tipsEnabled: !demoCheckout && !p.bookings.is_demo,
      open: Date.now() < Date.parse(p.bookings.ends_at),
    };
  }
  if (action === "dashboard") {
    const u = await user();
    return {
      email: u.email,
      now: Date.now(),
      admin: await hasAdminAccess(u),
      bookings: checked(
        await db()
          .from("bookings")
          .select("*,pages(slug,guest_slug,name,status,hidden),payments(kind,status)")
          .eq("buyer", u.id)
          .order("starts_at", { ascending: false }),
      ),
    };
  }
  if (action === "editor") {
    const p = await owned(z.uuid().parse(id));
    return {
      page: p,
      now: Date.now(),
      media: await Promise.all(
        checked(
          await db()
            .from("media")
            .select("id,status,path")
            .eq("page", id)
            .is("wish", null),
        ).map(async (m) => ({
          id: m.id,
          status: m.status,
          url: await signed(m.path),
        })),
      ),
      music: checked(await db().from("music").select("*").eq("active", true)),
    };
  }
  if (action === "admin-photo") {
    await admin();
    const file = checked(await db().from("media").select("path").eq("id", z.uuid().parse(id)).maybeSingle());
    if (!file) deny(404, "Photo unavailable.");
    return new Response(null, {
      status: 302,
      headers: { Location: await signed(file.path), "Cache-Control": "private, no-store" },
    });
  }
  if (action === "admin") {
    await admin();
    const d = db();
    const [pages, wishes, files, bookings, reports, music, pricing, refunds] =
      await Promise.all([
        d
          .from("pages")
          .select("id,name,age,message,revision,status")
          .order("created_at", { ascending: false }),
        d.from("wishes").select("id,page,author,body,status").order("created_at", { ascending: false }),
        d.from("media").select("id,page,wish,status").order("created_at", { ascending: false }),
        d
          .from("bookings")
          .select("id,starts_at,status,amount,is_demo")
          .order("starts_at", { ascending: false })
          .limit(100),
        d
          .from("reports")
          .select("*,pages(hidden,slug)")
          .order("created_at", { ascending: false })
          .limit(100),
        d.from("music").select("*"),
        d.from("pricing").select("*").single(),
        d
          .from("payments")
          .select("id,status,amount")
          .in("status", ["refund_due", "refund_pending", "refunded"])
          .limit(100),
      ]);
    return {
      pages: checked(pages),
      wishes: checked(wishes),
      media: checked(files),
      bookings: checked(bookings),
      reports: checked(reports),
      music: checked(music),
      pricing: checked(pricing),
      refunds: checked(refunds),
    };
  }
  deny(404, "Unknown route.");
}
async function write(action: string, req: Request) {
  const origin = req.headers.get("origin");
  const requestURL = new URL(req.url);
  const host = req.headers.get("host");
  const sameHostOrigin = host
    ? requestURL.protocol + "//" + host
    : requestURL.origin;
  if (origin && origin !== sameHostOrigin && origin !== process.env.SITE_URL)
    deny(403, "Invalid origin.");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY)
    deny(503, "Connect Supabase in .env.local to use accounts and bookings.");
  if (action === "content") {
    await limit(req, action, 60);
    return submitContent(req);
  }
  const v = await req.json(),
    d = db();
  if (action === "logout") {
    await (await session()).auth.signOut();
    return { ok: true };
  }
  if (action === "reserve") {
    deny(
      410,
      "Refresh the calendar to reserve an hourly slot using the updated booking flow.",
    );
  }
  if (action === "checkout") {
    const u = await user();
    const b = checked(
      await d
        .from("bookings")
        .select("*")
        .eq("buyer", u.id)
        .eq("id", z.uuid().parse(v.id))
        .maybeSingle(),
    );
    if (b?.is_demo && demoCheckout) {
      const {error} = await d.rpc("complete_demo_checkout",{p_id:b.id,p_buyer:u.id});
      if(error) deny(409,"Demo hold unavailable. Select another slot.");
      return {demo:true};
    }
    if (demoCheckout || b?.is_demo) deny(409,"This booking belongs to a different checkout mode.");
    if (!b || b.status !== "held" || Date.parse(b.expires_at) <= Date.now())
      deny(409, "The hold has ended. Choose an available slot.");
    return order(
      checked(
        await d
          .from("payments")
          .select("*")
          .eq("booking", b.id)
          .eq("kind", "booking")
          .single(),
      ),
    );
  }
  if (action === "tip") {
    if (demoCheckout) deny(409,"Tips are paused during demo checkout.");
    await limit(req, "tip", 12);
    const p = await lookup(z.uuid().parse(v.id), true);
    if (p.bookings.is_demo) deny(409,"Tips are disabled for demo bookings.");
    if (Date.now() >= Date.parse(p.bookings.ends_at))
      deny(409, "Celebration ended.");
    return order(
      checked(
        await d
          .from("payments")
          .insert({
            booking: p.id,
            kind: "tip",
            amount: z.number().int().min(100).max(100000).parse(v.amount),
          })
          .select("*")
          .single(),
      ),
    );
  }
  if (action === "cancel") {
    const u = await user();
    const r = await d.rpc("cancel_booking", {
      p_id: z.uuid().parse(v.id),
      p_buyer: u.id,
    });
    if (r.error)
      deny(409, "Full refunds are available until 24 hours before the slot.");
    return { ok: true };
  }
  if (action === "remove-photo") {
    const u = await user();
    const path = checked(
      await d.rpc("remove_buyer_photo", {
        p_id: z.uuid().parse(v.id),
        p_buyer: u.id,
      }),
    );
    if (!path) deny(409, "This photo cannot be removed.");
    checked(await d.storage.from("celebrations").remove([path]));
    return { ok: true };
  }
  if (action === "save") return savePage(v);
  if (action === "report") {
    await limit(req, action, 8);
    const p = await lookup(z.uuid().parse(v.id));
    checked(
      await d.from("reports").insert({
        page: p.id,
        reason: z.string().trim().min(3).max(600).parse(v.reason),
      }),
    );
    return { ok: true };
  }
  if (action === "reaction") {
    await limit(req, action, 180);
    const p = await lookup(z.uuid().parse(v.id));
    if (
      Date.now() < Date.parse(p.bookings.starts_at) ||
      Date.now() >= Date.parse(p.bookings.ends_at)
    )
      deny(409, "Reactions open during the spotlight.");
    const kind = z.enum(["heart", "confetti"]).parse(v.kind);
    const channel = d.channel("spotlight-" + p.slug, {
      config: { private: true },
    });
    try {
      await channel.httpSend("reaction", { kind });
    } finally {
      await d.removeChannel(channel);
    }
    return { ok: true };
  }
  await admin();
  if (action === "visibility") {
    checked(
      await d
        .from("pages")
        .update({ hidden: z.boolean().parse(v.hidden) })
        .eq("id", z.uuid().parse(v.id)),
    );
    return { ok: true };
  }
  if (action === "moderate") {
    const table = z.enum(["pages", "wishes", "media"]).parse(v.table);
    const status = z.enum(["approved", "rejected"]).parse(v.status);
    const id = z.uuid().parse(v.id);
    const changed =
      table === "pages"
        ? checked(
            await d
              .from("pages")
              .update({ status })
              .eq("id", id)
              .eq("status", "pending")
              .eq("revision", z.uuid().parse(v.revision))
              .select("id"),
          )
        : table === "wishes"
          ? checked(
              await d
                .from("wishes")
                .update({ status })
                .eq("id", id)
                .eq("status", "pending")
                .select("id"),
            )
          : checked(
              await d
                .from("media")
                .update({ status })
                .eq("id", id)
                .eq("status", "pending")
                .select("id"),
            );
    if (!changed.length)
      deny(409, "This item has changed. Refresh the queue.");
    return { ok: true };
  }
  if (action === "pricing") {
    const n = z.number().int().min(0).max(10000000);
    const p = z
      .object({
        base: n.positive(),
        weekend: n,
        peak: n,
        premium: n,
        memory: n,
        feature: n,
        peak_start: z.number().int().min(0).max(23),
        peak_end: z.number().int().min(1).max(24),
      })
      .parse(v);
    if (p.peak_end <= p.peak_start)
      deny(400, "Peak end must follow peak start.");
    checked(await d.from("pricing").update(p).eq("id", true));
    return { ok: true };
  }
  if (action === "refund") {
    await processRefund(z.uuid().parse(v.id));
    return { ok: true };
  }
  if (action === "music") {
    checked(
      await d
        .from("music")
        .update({ active: z.boolean().parse(v.active) })
        .eq("id", z.enum(["daydream", "candlelight"]).parse(v.id)),
    );
    return { ok: true };
  }
  deny(404, "Unknown action.");
}
async function handle(task: () => Promise<unknown>) {
  try {
    const result = await task();
    if (result instanceof Response) return result;
    return Response.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    if (err instanceof ZodError)
      return Response.json(
        { error: "Please check the submitted fields." },
        { status: 400 },
      );
    if (err instanceof HttpError)
      return Response.json({ error: err.message }, { status: err.status, headers: err.retryAfter ? {"Retry-After":String(err.retryAfter)} : {} });
    const ref = randomUUID();
    console.error(
      "WishHour request",
      ref,
      err instanceof Error ? err.message : "database request failed",
    );
    return Response.json(
      {
        error:
          "Request unsuccessful. Please retry. Reference " + ref.slice(0, 8),
      },
      { status: 500 },
    );
  }
}
export async function GET(req: Request, c: Context) {
  return handle(async () => read((await c.params).action, new URL(req.url)));
}
export async function POST(req: Request, c: Context) {
  return handle(async () => write((await c.params).action, req));
}
