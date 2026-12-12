import "server-only";
import {demoCheckout} from "./common";
import { checked, db, deny } from "./db";
export async function razor(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  if (demoCheckout) deny(409,"Payment processing is paused in demo mode.");
  const auth = Buffer.from(
    process.env.RAZORPAY_KEY_ID + ":" + process.env.RAZORPAY_KEY_SECRET,
  ).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/" + path, {
    method: "POST",
    headers: {
      Authorization: "Basic " + auth,
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) deny(502, "Payment provider is unavailable. Try again shortly.");
  return res.json();
}
export async function order(payment: {
  id: string;
  amount: number;
  order_id: string | null;
}) {
  let id = payment.order_id;
  if (!id) {
    const result = await razor("orders", {
      amount: payment.amount,
      currency: "INR",
      receipt: payment.id,
    });
    const saved = checked(
      await db()
        .from("payments")
        .update({ order_id: result.id })
        .eq("id", payment.id)
        .is("order_id", null)
        .select("order_id")
        .maybeSingle(),
    );
    id =
      saved?.order_id ??
      checked(
        await db()
          .from("payments")
          .select("order_id")
          .eq("id", payment.id)
          .single(),
      ).order_id;
  }
  return {
    order_id: id,
    amount: payment.amount,
    key: process.env.RAZORPAY_KEY_ID,
  };
}

export async function processRefund(id: string) {
  const d = db();
  const p = checked(
    await d
      .from("payments")
      .select("id,provider_id,amount,refund_id")
      .eq("id", id)
      .eq("status", "refund_due")
      .maybeSingle(),
  );
  if (!p) return;
  const key = p.refund_id ?? p.id;
  const r = await razor(
    "payments/" + p.provider_id + "/refund",
    { amount: p.amount, receipt: key },
    { "X-Refund-Idempotency": key },
  );
  checked(
    await d
      .from("payments")
      .update({
        refund_id: r.id,
        status: r.status === "processed" ? "refunded" : "refund_pending",
      })
      .eq("id", p.id)
      .eq("status", "refund_due"),
  );
}
