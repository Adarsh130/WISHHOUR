"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import ConfirmDialog, { type Confirmation } from "./ConfirmDialog";
import { StatusBadge } from "./AdminTable";
import ShareLink from "./ShareLink";
import { api, message, pay } from "./client";
import { when, money } from "@/lib/common";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
export function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(location.search).has("expired"))
      setError("Sign-in didn’t finish. Please try again with Google.");
  }, []);
  async function signInWithGoogle() {
    setError("");
    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const next = new URLSearchParams(location.search).get("next");
      const redirectTo = new URL("/auth/callback", location.origin);
      if (next) redirectTo.searchParams.set("next", next);
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: redirectTo.toString() },
      });
      if (authError) throw authError;
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="panel form narrow">
      <p>
        Sign in with Google to book a spotlight and manage your celebrations.
      </p>
      <button
        type="button"
        className="btn primary"
        disabled={busy}
        onClick={signInWithGoogle}
      >
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>
      {error && <p role="alert">{error}</p>}
      <Link href="/#book">Back to calendar</Link>
    </div>
  );
}
export function Dashboard({ id }: { id?: string }) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [data, D] = useState<any>(),
    [error, F] = useState(""),
    [busy, B] = useState(false),
    [now, N] = useState(0),
    [verifying, setVerifying] = useState<string | null>(null);
  async function refresh() {
    try {
      const x = await api("dashboard");
      D(x);
      N(x.now);
    } catch (e) {
      if ((e as any).status === 401) location.replace("/login?next=" + encodeURIComponent(location.pathname));
      else F(message(e));
    }
  }
  useEffect(() => {
    setVerifying(sessionStorage.getItem("wishhour-verifying"));
    refresh();
    const t = setInterval(refresh, id ? 3500 : 30000);
    const tick = setInterval(() => N(previous => previous + 1000), 1000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(t);
      clearInterval(tick);
      window.removeEventListener("focus", refresh);
    };
  }, [id]);
  async function run(fn: () => Promise<void>) {
    B(true);
    F("");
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
          {error} <button onClick={() => { F(""); void refresh(); }}>Refresh bookings</button>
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
                  await fetch("/auth/signout", { method: "POST" });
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
              const start = Date.parse(b.starts_at);
              const end = Date.parse(b.ends_at);
              const ended = now >= end;
              const memoryEnd = end + 7 * 86400000;
              const expiredMemory = !b.memory && now >= memoryEnd;
              const editable = now < start - 7200000;
              const deadline = Math.min(Date.parse(b.starts_at), Date.parse(b.expires_at));
              const held =
                  b.status === "held" && deadline > now,
                remaining = Math.max(
                  0,
                  Math.ceil((deadline - now) / 1000),
                );
              return (
                <article className="panel form" key={b.id}>
                  <div className="booking-status">
                    <StatusBadge status={b.status === "held" && !held ? "expired" : b.status} />
                    {b.is_demo && <span className="status-badge">Demo</span>}
                  </div>
                  <h2>{when(b.starts_at)}</h2>
                  <p>
                    {(Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 60000}{" "}
                    minutes · {money(b.amount)}{b.is_demo && " demo price · ₹0 charged"}
                  </p>
                  {(b.status === "expired" || (b.status === "held" && !held)) && (
                    <Link className="btn light" href="/book">Hold expired · choose another hour</Link>
                  )}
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
                            if (result.demo) {
                              if (Date.parse(b.starts_at) - now > 7200000) {
                                location.replace("/edit/" + b.id);
                                return;
                              }
                              await refresh();
                              return;
                            }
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
                      {b.pages.hidden ? (
                        <p>This spotlight is currently unavailable for sharing.</p>
                      ) : expiredMemory ? (
                        <p>The seven-day memory has ended. Sharing is closed.</p>
                      ) : (
                        <>
                          <div className="booking-next">
                            <h3>{b.pages.name || "Birthday spotlight"}</h3>
                            <p>{ended
                              ? b.memory ? "Permanent memory" : "Memory available until " + when(new Date(memoryEnd).toISOString())
                              : now >= start ? "Live now · Guest wishes close at " + when(b.ends_at)
                              : editable ? "Edit until " + when(new Date(start - 7200000).toISOString())
                              : "Editing is closed. Guests can still send photos and wishes."}</p>
                            {!ended && b.pages.name && <p>Birthday message · {b.pages.status === "pending" ? "Awaiting review" : b.pages.status}. Photos are reviewed separately.</p>}
                            {editable && (
                              <Link className="btn primary" href={"/edit/" + b.id}>
                                {b.pages.name ? "Edit photos & birthday wish" : "Add photos & birthday wish"}
                              </Link>
                            )}
                          </div>
                          <div className="share-grid">
                            <ShareLink path={"/live/" + b.pages.slug}
                              title={ended ? "Open memory" : "Open private spotlight"}
                              hint={ended ? "Share the saved celebration." : "Send to the birthday person. The show starts automatically."}/>
                            {!ended && <ShareLink path={"/wish/" + b.pages.guest_slug}
                              title="Open guest wish form"
                              hint="Invite friends to add a photo and wish before the show ends."/>}
                          </div>
                        </>
                      )}
                      {Date.parse(b.starts_at) - now >= 86400000 && (
                        <button
                          disabled={busy}
                          className="btn light"
                          onClick={() => setConfirmation({
                            title: "Cancel booking",
                            detail: b.is_demo ? "This releases your demo booking." : "This releases your booking and requests a full refund.",
                            confirm: () => void run(async () => {
                              await api("cancel", { id: b.id });
                              await refresh();
                            }),
                          })}
                        >
                          Cancel booking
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
      <ConfirmDialog request={confirmation} close={() => setConfirmation(null)} />
    </div>
  );
}
