import { z, ZodError } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { admin, checked, db, deny, HttpError, session, user } from "@/lib/db";
import { owned, savePage, submitContent } from "@/lib/content";
import { lookup, readShow, signed } from "@/lib/celebration";
import { defaults, demoCheckout } from "@/lib/common";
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
    const start = Date.parse(day + "T00:00:00+05:30");
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL)
      return { pricing: defaults, busy: [], now: Date.now(), preview: true };
    const d = db();
    const [pricing, busy] = await Promise.all([
      d.from("pricing").select("*").single(),
      d
        .from("bookings")
        .select("starts_at,ends_at,status,expires_at")
        .lt("starts_at", new Date(start + 8 * 86400000).toISOString())
        .gt("ends_at", new Date(start).toISOString())
        .or(
          "status.eq.confirmed,and(status.eq.held,expires_at.gt." +
            new Date().toISOString() +
            ")",
        ),
    ]);
    return {
      pricing: checked(pricing),
      busy: checked(busy).map(({ starts_at, ends_at, status }) => ({
        status,
        starts_at,
        ends_at,
      })),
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
      admin: checked(
        await db().from("users").select("is_admin").eq("id", u.id).single(),
      ).is_admin,
      bookings: checked(
        await db()
          .from("bookings")
          .select("*,pages(slug,guest_slug),payments(kind,status)")
          .eq("buyer", u.id)
          .order("starts_at", { ascending: false }),
      ),
    };
  }
  if (action === "editor") {
    const p = await owned(z.uuid().parse(id));
    return {
      page: p,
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
  if (action === "admin") {
    await admin();
    const d = db();
    const [pages, wishes, files, bookings, reports, music, pricing, refunds] =
      await Promise.all([
        d
          .from("pages")
          .select("id,name,age,message,revision")
          .eq("status", "pending")
          .neq("name", ""),
        d.from("wishes").select("id,author,body").eq("status", "pending"),
        d.from("media").select("id,path").eq("status", "pending"),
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
      media: await Promise.all(
        checked(files).map(async (f) => ({ ...f, url: await signed(f.path) })),
      ),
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
  if (action === "login" || action === "verify") {
    await limit(req, action, 20);
    const email = z.email().parse(v.email);
    const auth = (await session()).auth;
    const { error } =
      action === "login"
        ? await auth.signInWithOtp({
            email,
            options: { emailRedirectTo: new URL("/auth/callback", process.env.SITE_URL || req.url).href },
          })
        : await auth.verifyOtp({
            email,
            token: z
              .string()
              .regex(/^\d{6,10}$/)
              .parse(v.code),
            type: "email",
          });
    if (error?.code === "over_email_send_rate_limit" || error?.message.toLowerCase().includes("email rate limit"))
      throw new HttpError(429, "The sign-in email quota is full. Check your inbox and spam for an existing link, or try again in about an hour.", 3600);
    if (error?.status === 429)
      throw new HttpError(429, "Too many sign-in attempts. Please wait before trying again.", 60);
    if (error) deny(400, error.message);
    return { ok: true };
  }
  if (action === "logout") {
    await (await session()).auth.signOut();
    return { ok: true };
  }
  if (action === "reserve") {
    const u = await user();
    await limit(req, action, 15);
    const p = z
      .object({
        start: z.iso.datetime(),
        minutes: z.number().int().min(60).max(10080),
        premium: z.boolean(),
        memory: z.boolean(),
        feature: z.boolean(),
        expected: z.number().int().positive(),
      })
      .parse(v);
    const r = await d.rpc(demoCheckout ? "reserve_demo" : "reserve", {
      p_buyer: u.id,
      p_start: p.start,
      p_minutes: p.minutes,
      p_premium: p.premium,
      p_memory: p.memory,
      p_feature: p.feature,
      p_expected: p.expected,
    });
    if (r.error)
      deny(
        409,
        "The time or price changed. Refresh the calendar and try again.",
      );
    return { id: r.data.id };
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
    let q = d
      .from(table)
      .update({ status: z.enum(["approved", "rejected"]).parse(v.status) })
      .eq("id", z.uuid().parse(v.id))
      .eq("status", "pending");
    if (table === "pages") q = q.eq("revision", z.uuid().parse(v.revision));
    if (!checked(await q.select("id")).length)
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
    return Response.json(await task(), {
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
