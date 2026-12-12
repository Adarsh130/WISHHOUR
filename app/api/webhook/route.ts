import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return new Response("Unavailable", { status: 503 });
  const body = Buffer.from(await req.arrayBuffer());
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  const digest = createHmac("sha256", secret).update(body).digest();
  if (
    !/^[a-f0-9]{64}$/i.test(signature) ||
    !timingSafeEqual(digest, Buffer.from(signature, "hex"))
  )
    return new Response("Invalid signature", { status: 401 });
  const event = JSON.parse(body.toString());
  if (event.event === "payment.captured") {
    const p = event.payload.payment.entity;
    const { error } = await db().rpc("capture", {
      p_order: p.order_id,
      p_id: p.id,
      p_amount: p.amount,
      p_currency: p.currency,
    });
    if (error)
      return new Response("Capture reconciliation pending", { status: 503 });
  }
  if (event.event === "refund.processed" || event.event === "refund.failed") {
    const r = event.payload.refund.entity;
    const { error } = await db()
      .from("payments")
      .update({
        status: event.event === "refund.processed" ? "refunded" : "refund_due",
        refund_id: r.id,
      })
      .eq("provider_id", r.payment_id)
      .eq("amount", r.amount)
      .neq("status", "refunded");
    if (error) return new Response("Retry", { status: 503 });
  }
  return Response.json({ received: true });
}
