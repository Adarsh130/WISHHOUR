"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { api, message, pay } from "./client";
import { when, money } from "@/lib/common";
export function Login() {
  const [email, E] = useState(""),
    [code, C] = useState(""),
    [sent, S] = useState(false),
    [error, F] = useState(""),
    [busy, B] = useState(false);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    const tick = () => setWait(Math.max(0, Math.ceil((Number(localStorage.getItem("wishhour-email-retry")) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  function pauseSend(seconds: number) {
    localStorage.setItem("wishhour-email-retry", String(Date.now() + seconds * 1000));
    setWait(seconds);
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    F("");
    B(true);
    try {
      if (!sent) {
        await api("login", { email });
        pauseSend(60);
        S(true);
      } else {
        await api("verify", { email, code });
        if (new URLSearchParams(location.search).get("next") === "booking") {
          const raw = sessionStorage.getItem("wishhour-choice");
          if (raw) {
            const b = await api("reserve", JSON.parse(raw));
            sessionStorage.removeItem("wishhour-choice");
            location.assign("/checkout/" + b.id);
            return;
          }
        }
        location.assign("/dashboard");
      }
    } catch (e) {
      if (!sent && (e as {retryAfter?:number}).retryAfter) pauseSend((e as {retryAfter:number}).retryAfter);
      F(message(e));
    } finally {
      B(false);
    }
  }
  return (
    <form className="panel form narrow" onSubmit={submit}>
      <p>
        {sent
          ? "Open the sign-in link sent to " + email + " in this browser. If your email contains a code, enter it below."
          : "Use your email to book a spotlight and manage your celebrations."}
      </p>
      <label>
        Email address
        <input
          type="email"
          value={email}
          required
          readOnly={sent}
          onChange={(e) => E(e.target.value)}
        />
      </label>
      {sent && (
        <label>
          Sign-in code
          <input
            autoComplete="one-time-code"
            inputMode="numeric"
            required
            value={code}
            onChange={(e) => C(e.target.value)}
          />
        </label>
      )}
      <button className="btn primary" disabled={busy || (!sent && wait > 0)}>
        {sent ? "Verify code" : wait > 0 ? "Retry in " + Math.floor(wait/60) + ":" + String(wait%60).padStart(2,"0") : "Email me a sign-in link"}
      </button>
      {!sent && <button type="button" disabled={!email} onClick={()=>{S(true);F("")}}>I already have a code</button>}
      {sent && (
        <button
          type="button"
          onClick={() => {
            S(false);
            C("");
          }}
        >
          Change email or resend
        </button>
      )}
      <p role="alert">{error}</p>
      <Link href="/#book">Back to calendar</Link>
    </form>
  );
}
export function Dashboard({ id }: { id?: string }) {
  const [data, D] = useState<any>(),
    [error, F] = useState(""),
    [busy, B] = useState(false),
    [now, N] = useState(0),
    [verifying, setVerifying] = useState<string | null>(null);
  async function refresh() {
    try {
      const x = await api("dashboard");
      D(x);
      N(Date.now());
      F("");
    } catch (e) {
      if ((e as any).status === 401) location.replace("/login");
      else F(message(e));
    }
  }
  useEffect(() => {
    setVerifying(sessionStorage.getItem("wishhour-verifying"));
    refresh();
    const t = setInterval(refresh, id ? 3500 : 30000);
    const tick = setInterval(() => N(Date.now()), 1000);
    return () => {
      clearInterval(t);
      clearInterval(tick);
    };
  }, [id]);
  async function run(fn: () => Promise<void>) {
    B(true);
    try {
      await fn();
    } catch (e) {
      F(message(e));
    } finally {
      B(false);
    }
  }
  return (
    <div className="form">
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p>Loading your bookings…</p>}
      {data && (
        <>
          <div className="bar">
            <span>{data.email}</span>
            {data.admin && <Link href="/admin">Admin panel</Link>}
            <button
              onClick={() =>
                run(async () => {
                  await api("logout", {});
                  location.assign("/");
                })
              }
            >
              Sign out
            </button>
          </div>
          {(!data.bookings.length ||
            (id && !data.bookings.some((b: any) => b.id === id))) && (
            <div className="panel">
              <p>
                {id
                  ? "Booking not found."
                  : "Your booked spotlights will appear here."}
              </p>
              <Link className="btn primary" href="/#book">
                Find an hour
              </Link>
            </div>
          )}
          {data.bookings
            .filter((b: any) => !id || b.id === id)
            .map((b: any) => {
              const held =
                  b.status === "held" && Date.parse(b.expires_at) > now,
                remaining = Math.max(
                  0,
                  Math.ceil((Date.parse(b.expires_at) - now) / 1000),
                );
              return (
                <article className="panel form" key={b.id}>
                  <div className="eyebrow">
                    {b.is_demo && "Demo · "}{b.status === "held" && !held ? "expired" : b.status}
                  </div>
                  <h2>{when(b.starts_at)}</h2>
                  <p>
                    {(Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 60000}{" "}
                    minutes · {money(b.amount)}{b.is_demo && " demo price · ₹0 charged"}
                  </p>
                  {held && verifying === b.id && (
                    <p role="status">
                      Payment submitted. Waiting for Razorpay’s verified
                      confirmation…
                    </p>
                  )}
                  {held && verifying !== b.id && (
                    <>
                      <p>
                        Held for {Math.floor(remaining / 60)}:
                        {String(remaining % 60).padStart(2, "0")}. {b.is_demo ? "Confirm to create your demo spotlight." : "Confirmation appears after Razorpay verifies your payment."}
                      </p>
                      <button
                        disabled={busy}
                        className="btn primary"
                        onClick={() =>
                          run(async () => {
                            const result = await api("checkout", { id:b.id });
                            if(result.demo){if(Date.parse(b.starts_at)-Date.now()>7200000){location.assign("/edit/"+b.id);return;}await refresh();return;}
                            await pay(result, () => {
                              sessionStorage.setItem(
                                "wishhour-verifying",
                                b.id,
                              );
                              setVerifying(b.id);
                              void refresh();
                            });
                          })
                        }
                      >
                        {b.is_demo ? "Confirm demo booking" : "Pay "+money(b.amount)}
                      </button>
                    </>
                  )}
                  {b.status === "confirmed" && b.pages && (
                    <>
                      <div className="buttons">
                        {now < Date.parse(b.starts_at) - 7200000 && (
                          <Link className="btn primary" href={"/edit/" + b.id}>
                            Add photos & birthday wish
                          </Link>
                        )}
                        <Link
                          className="btn light"
                          href={"/live/" + b.pages.slug}
                        >
                          Open spotlight
                        </Link>
                      </div>
                      <label>
                        Private live link
                        <input
                          readOnly
                          onFocus={(e) => e.target.select()}
                          value={location.origin + "/live/" + b.pages.slug}
                        />
                      </label>
                      {now<Date.parse(b.ends_at)&&<Link href={"/wish/"+b.pages.guest_slug}>Open guest photo & wish form →</Link>}
                      <label>
                        Guest contribution link
                        <input
                          readOnly
                          onFocus={(e) => e.target.select()}
                          value={
                            location.origin + "/wish/" + b.pages.guest_slug
                          }
                        />
                      </label>
                      {Date.parse(b.starts_at) - now >= 86400000 && (
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (
                              confirm(
                                b.is_demo ? "Cancel this demo booking?" : "Cancel this booking and request a full refund?",
                              )
                            )
                              run(async () => {
                                await api("cancel", { id: b.id });
                                await refresh();
                              });
                          }}
                        >
                          {b.is_demo ? "Cancel demo booking" : "Cancel for a full refund"}
                        </button>
                      )}
                    </>
                  )}
                  {b.payments
                    .filter(
                      (p: any) =>
                        p.kind === "booking" && p.status.startsWith("refund"),
                    )
                    .map((p: any) => (
                      <p key={p.status}>
                        Refund status · {p.status.replace("_", " ")}
                      </p>
                    ))}
                </article>
              );
            })}
        </>
      )}
    </div>
  );
}
