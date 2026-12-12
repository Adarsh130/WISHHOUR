import { db, checked } from "@/lib/db";
import { processRefund } from "@/lib/payment";
import { when } from "@/lib/common";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response("Forbidden", { status: 403 });
  const d = db(),
    now = new Date().toISOString();
  checked(
    await d
      .from("bookings")
      .update({ status: "expired" })
      .eq("status", "held")
      .lte("expires_at", now),
  );
  const errors: string[] = [];
  for (const p of checked(
    await d.from("payments").select("*").eq("status", "refund_due").limit(25),
  )) {
    try {
      await processRefund(p.id);
    } catch {
      errors.push(p.id);
    }
  }
  for (const j of checked(
    await d
      .from("email_jobs")
      .select("*,bookings!inner(buyer,status,starts_at,pages(slug,guest_slug))")
      .eq("sent", false)
      .lte("due_at", now)
      .order("due_at")
      .limit(40),
  )) {
    try {
      const b = j.bookings,
        site = process.env.SITE_URL;
      if (
        b.status === "confirmed" &&
        (j.kind === "confirmation" || Date.parse(b.starts_at) > Date.now())
      ) {
        const u = await d.auth.admin.getUserById(b.buyer);
        if (!u.data.user?.email) throw Error();
        const title =
          j.kind === "confirmation"
            ? "Your WishHour is booked"
            : "Your spotlight starts soon";
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + process.env.RESEND_API_KEY,
            "Content-Type": "application/json",
            "Idempotency-Key": j.id,
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM,
            to: [u.data.user.email],
            subject: title,
            text:
              title +
              " on " +
              when(b.starts_at) +
              ".\nEdit: " +
              site +
              "/edit/" +
              j.booking +
              "\nLive: " +
              site +
              "/live/" +
              b.pages.slug +
              "\nInvite wishes: " +
              site +
              "/wish/" +
              b.pages.guest_slug,
          }),
        });
        if (!r.ok) throw Error();
      }
      checked(await d.from("email_jobs").update({ sent: true }).eq("id", j.id));
    } catch {
      errors.push(j.id);
    }
  }
  return Response.json(
    { retry: errors },
    { status: errors.length ? 503 : 200 },
  );
}
