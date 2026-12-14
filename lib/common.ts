export const demoCheckout = process.env.NEXT_PUBLIC_PAYMENT_MODE !== "razorpay";
export const zone = "Asia/Kolkata";
export const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: n % 100 ? 2 : 0,
  }).format(n / 100);
export const when = (v: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: zone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(v)) + " IST";
export function istDay(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
export const defaults = {
  base: 49900,
  weekend: 10000,
  peak: 5000,
  peak_start: 18,
  peak_end: 23,
  premium: 9900,
  memory: 14900,
  feature: 19900,
};
export type Pricing = typeof defaults;
export type SlotPricing = {
  base: number;
  weekend_multiplier: number;
};
export function slotQuote(start: string, pricing: SlotPricing) {
  const ist = new Date(Date.parse(start) + 330 * 60000);
  const weekend = [0, 6].includes(ist.getUTCDay());
  return weekend
    ? Math.round(pricing.base * pricing.weekend_multiplier)
    : pricing.base;
}
export function quote(
  start: string,
  minutes: number,
  p: Pricing,
  extras: { premium: boolean; memory: boolean; feature: boolean },
) {
  let total = 0;
  for (let i = 0; i < minutes; i++) {
    const t = new Date(Date.parse(start) + (330 + i) * 60000);
    total +=
      p.base +
      ([0, 6].includes(t.getUTCDay()) ? p.weekend : 0) +
      (t.getUTCHours() >= p.peak_start && t.getUTCHours() < p.peak_end
        ? p.peak
        : 0);
  }
  return (
    Math.round(total / 60) +
    (extras.premium ? p.premium : 0) +
    (extras.memory ? p.memory : 0) +
    (extras.feature ? p.feature : 0)
  );
}
