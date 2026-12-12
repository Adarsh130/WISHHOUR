export async function api<T = any>(action: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const r = await fetch("/api/" + action, {
    method: body === undefined ? "GET" : "POST",
    headers:
      body === undefined || form ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await r.json();
  if (!r.ok)
    throw Object.assign(new Error(data.error ?? "Request failed."), {
      status: r.status,
      retryAfter: Number(r.headers.get("Retry-After")) || 0,
    });
  return data;
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
export async function pay(
  data: { key: string; amount: number; order_id: string },
  done: () => void,
) {
  if (!(window as any).Razorpay)
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve();
      s.onerror = () => reject(Error("Checkout failed to load."));
      document.body.appendChild(s);
    });
  new (window as any).Razorpay({
    ...data,
    currency: "INR",
    name: "WishHour",
    description: "Birthday spotlight",
    theme: { color: "#bb4265" },
    handler: done,
  }).open();
}
