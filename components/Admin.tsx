"use client";
import { useEffect, useState } from "react";
import { api, message } from "./client";
import AdminTable, { StatusBadge } from "./AdminTable";
import ConfirmDialog, { type Confirmation } from "./ConfirmDialog";
import { when, money, istDay } from "@/lib/common";
type Submission = {
  id: string;
  page?: string;
  wish?: string | null;
  name?: string;
  age?: number | null;
  message?: string;
  author?: string;
  body?: string;
  revision?: string;
  status: "pending" | "approved" | "rejected";
};
type ContentTable = "pages" | "wishes" | "media";
function AdminPhoto({ id }: { id: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <button className="btn light" onClick={() => setFailed(false)}>
      Retry photo
    </button>
  ) : (
    <img
      loading="lazy"
      src={"/api/admin-photo?id=" + id}
      alt="Birthday submission"
      onError={() => setFailed(true)}
    />
  );
}
const groups = [
  { label: "Content", tabs: ["Moderation", "Photos", "Wishes", "Reports"] },
  { label: "Operations", tabs: ["Bookings", "Refunds"] },
  { label: "Settings", tabs: ["Pricing", "Music"] },
];
const tabs = groups.flatMap(group => group.tabs);
const tabId = (tab: string) => "admin-" + tab.toLowerCase();

export default function Admin() {
  const [booking, setBooking] = useState("");
  const [filter, setFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pricingError, setPricingError] = useState("");
  function openTab(tab: string, bookingId = "", focusPanel = false) {
    const url = new URL(location.href);
    url.searchParams.set("tab", tab.toLowerCase());
    if (bookingId) url.searchParams.set("booking", bookingId);
    else url.searchParams.delete("booking");
    if (url.href !== location.href) history.pushState(null, "", url);
    if (focusPanel) {
      setMobileOpen(false);
      requestAnimationFrame(() => document.getElementById("admin-panel")?.focus());
    }
    T(tab);
    setBooking(bookingId);
    setFilter("all");
    M("");
  }
  const [data, D] = useState<any>(),
    [msg, M] = useState(""),
    [tab, T] = useState("Moderation");
  async function load() {
    try {
      D(await api("admin"));
    } catch (e) {
      setFailed(true);
      M("Couldn’t load admin data. Select Refresh to try again.");
    }
  }
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(location.search);
      T(tabs.find(tab => tab.toLowerCase() === params.get("tab")) ?? "Moderation");
      setBooking(params.get("booking") ?? "");
      setFilter("all");
    };
    restore();
    window.addEventListener("popstate", restore);
    load();
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("popstate", restore);
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function act(action: string, body: unknown) {
    setSaving(true);
    try {
      await api(action, body);
      setFailed(false);
      M("Changes saved.");
      await load();
    } catch (e) {
      setFailed(true);
      M(message(e));
    } finally {
      setSaving(false);
    }
  }
  const pages: Submission[] = data?.pages ?? [];
  const wishes: Submission[] = data?.wishes ?? [];
  const photos: Submission[] = data?.media ?? [];
  const content: Record<ContentTable, Submission[]> = {
    pages: pages.filter((p) => p.name || p.message),
    wishes,
    media: photos,
  };
  const entries = (Object.keys(content) as ContentTable[]).flatMap((table) =>
    content[table].map((item) => ({ table, item })),
  );
  const pending = entries.filter(({ item }) => item.status === "pending");
  const gallery = tab === "Photos" || tab === "Wishes";
  const visible =
    tab === "Moderation"
      ? pending
      : entries.filter(
          ({ table, item }) =>
            (tab === "Photos" ? table === "media" : table !== "media") &&
            (!booking || (item.page ?? item.id) === booking) &&
            (filter === "all" || item.status === filter),
        );
  const counts: Record<string, number> = {
    Moderation: pending.length, Photos: photos.length, Wishes: wishes.length + content.pages.length,
    Reports: data?.reports.length ?? 0, Refunds: data?.refunds.length ?? 0,
  };
  const confirmed = (data?.bookings ?? []).filter((b: any) => b.status === "confirmed");
  const stats = [
    { label: "Recent bookings", value: data?.bookings.length },
    { label: "Today’s spotlights (IST)", value: confirmed.filter((b: any) => istDay(new Date(b.starts_at)) === istDay()).length },
    { label: "Confirmed booking value", value: money(confirmed.reduce((total: number, b: any) => total + (b.is_demo ? 0 : b.amount), 0)) },
    { label: "Awaiting review", value: pending.length },
  ];

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <button type="button" className="btn light admin-toggle" aria-expanded={mobileOpen}
          aria-controls="admin-sections" onClick={() => setMobileOpen(!mobileOpen)}>Admin sections</button>
        <div id="admin-sections" className={mobileOpen ? "admin-sections is-open" : "admin-sections"}
          role="tablist" aria-label="Admin sections" aria-orientation={mobileOpen ? "horizontal" : "vertical"}
          onKeyDown={event => {
            const index = tabs.indexOf(tab);
            const next = ({ ArrowDown: (index + 1) % tabs.length, ArrowUp: (index + tabs.length - 1) % tabs.length,
              ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length,
              Home: 0, End: tabs.length - 1 } as Record<string, number>)[event.key];
            if (next === undefined) return;
            event.preventDefault();
            openTab(tabs[next]);
            const target = document.getElementById(tabId(tabs[next]));
            target?.focus();
            target?.scrollIntoView({ block: "nearest", inline: "nearest" });
          }}>
          {groups.map(group => <div key={group.label} role="group" aria-label={group.label}>
            <p aria-hidden="true">{group.label}</p>
            {group.tabs.map(t => <button type="button" role="tab" key={t} id={tabId(t)}
              aria-selected={t === tab} aria-controls="admin-panel" tabIndex={t === tab ? 0 : -1}
              onClick={() => openTab(t, gallery && ["Photos", "Wishes"].includes(t) ? booking : "")}>
              {t}{counts[t] !== undefined && <span className="admin-count">{counts[t]}</span>}
            </button>)}
          </div>)}
        </div>
      </aside>
      <div className="admin-main">
        <div className="admin-topbar"><h2>{tab}</h2>
          <button type="button" className="btn light" onClick={() => { M(""); setFailed(false); void load(); }}>Refresh</button>
        </div>
        {msg && <div className="admin-toast">
          <p role={failed ? "alert" : "status"}>{msg}</p>
          <button className="btn light" onClick={() => M("")}>Dismiss</button>
        </div>}
        {data && <dl className="admin-stats" aria-label="Summary of loaded records">
          {stats.map(stat => <div className="panel" key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}
        </dl>}
        <section id="admin-panel" role="tabpanel" aria-labelledby={tabId(tab)} tabIndex={0} className="panel form">
          {data ? <>
            {(gallery || tab === "Moderation") && (
              <>
                <div className="admin-filters">
                  {gallery && (
                    <>
                      <label>
                        Celebration
                        <select
                          value={booking}
                          onChange={event => {
                            const value = event.target.value;
                            setBooking(value);
                            const url = new URL(location.href);
                            if (value) url.searchParams.set("booking", value);
                            else url.searchParams.delete("booking");
                            history.replaceState(null, "", url);
                          }}
                        >
                          <option value="">All celebrations</option>
                          {pages.map((page) => {
                            const slot = data.bookings.find(
                              (b: { id: string }) => b.id === page.id,
                            );
                            return (
                              <option key={page.id} value={page.id}>
                                {page.name || "Birthday"} ·{" "}
                                {slot
                                  ? when(slot.starts_at)
                                  : page.id.slice(0, 8)}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                      <label>
                        Review status
                        <select
                          value={filter}
                          onChange={(e) => setFilter(e.target.value)}
                        >
                          <option value="all">All statuses</option>
                          <option value="pending">Pending</option>
                          <option value="approved">Approved</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </label>
                    </>
                  )}

                </div>
                {!visible.length && (
                  <p>
                    {gallery
                      ? "No submissions match this selection."
                      : "No pending submissions. Open Photos or Wishes to see reviewed content."}
                  </p>
                )}
                <div className="admin-submissions">
                  {visible.map(({ table, item }) => {
                    const page = pages.find(
                      (p) => p.id === (item.page ?? item.id),
                    );
                    const guest = wishes.find((w) => w.id === item.wish);
                    return (
                      <article key={table + item.id}>
                        {table === "media" && <AdminPhoto id={item.id} />}
                        <small>
                          {table === "pages"
                            ? "Birthday message"
                            : table === "wishes"
                              ? "Guest wish"
                              : item.wish
                                ? "Guest photo"
                                : "Buyer photo"}{" "}
                          <StatusBadge status={item.status} />
                        </small>
                        <h3>
                          {page?.name || "Birthday spotlight"}
                          {page?.age != null ? " · " + page.age : ""}
                        </h3>
                        {(item.author || guest) && (
                          <small>From {item.author || guest?.author}</small>
                        )}
                        <p>{item.message || item.body || guest?.body}</p>
                        {item.status === "pending" && (
                          <div className="buttons">
                            {["approved", "rejected"].map((status) => (
                              <button
                                key={status}
                                disabled={saving}
                                className="btn light"
                                onClick={() => {
                                  const submit = () => void act("moderate", {
                                    table, id: item.id, revision: item.revision, status,
                                  });
                                  if (status === "approved") submit();
                                  else setConfirmation({
                                    title: "Reject submission",
                                    detail: "This submission will stay hidden from the spotlight.",
                                    confirm: submit,
                                  });
                                }}
                              >
                                {status === "approved" ? "Approve" : "Reject"}
                              </button>
                            ))}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </>
            )}
            {tab === "Bookings" && <AdminTable key={tab} title="Bookings" empty="No bookings yet. New bookings will appear here."
              rows={data.bookings.map((b: any) => ({
                id: b.id, label: when(b.starts_at), detail: (b.is_demo ? "Demo · " : "") + b.id,
                status: b.status, order: Date.parse(b.starts_at), amount: b.amount,
                displayAmount: money(b.amount),
                actions: pages.some(page => page.id === b.id) && <>
                  <button className="btn light" onClick={() => openTab("Photos", b.id, true)}>
                    Photos ({photos.filter(photo => photo.page === b.id).length})
                  </button>
                  <button className="btn light" onClick={() => openTab("Wishes", b.id, true)}>
                    Wishes ({wishes.filter(wish => wish.page === b.id).length + content.pages.filter(page => page.id === b.id).length})
                  </button>
                </>,
              }))} />}
            {tab === "Refunds" && <AdminTable key={tab} title="Refunds" empty="No refunds in the queue."
              rows={data.refunds.map((r: any, index: number) => ({
                id: r.id, label: "Refund " + r.id.slice(0, 8), detail: r.id, order: -index,
                status: r.status, amount: r.amount, displayAmount: money(r.amount),
                actions: r.status === "refund_due" && <button className="btn light" disabled={saving}
                  onClick={() => setConfirmation({ title: "Process refund", detail: "Send the " + money(r.amount) + " refund for this payment.",
                    confirm: () => void act("refund", { id: r.id }) })}>Process refund</button>,
              }))} />}
            {tab === "Reports" && <AdminTable key={tab} title="Reports" empty="No reports received."
              rows={data.reports.map((r: any) => ({
                id: r.id, label: r.reason, detail: when(r.created_at) + " · " + r.page,
                order: Date.parse(r.created_at), status: r.pages?.hidden ? "hidden" : "visible",
                actions: r.pages && <>
                  <a className="btn light" href={"/live/" + r.pages.slug} target="_blank" rel="noreferrer">Open page</a>
                  <button className="btn light" disabled={saving} onClick={() => {
                    const update = () => void act("visibility", { id: r.page, hidden: !r.pages.hidden });
                    if (r.pages.hidden) update();
                    else setConfirmation({ title: "Hide spotlight", detail: "Viewers won’t be able to open this spotlight.", confirm: update });
                  }}>{r.pages.hidden ? "Restore spotlight" : "Hide spotlight"}</button>
                </>,
              }))} />}
            {tab === "Music" && !data.music.length && <p>No music tracks are available.</p>}
            {tab === "Music" &&
              data.music.map((m: any) => (
                <label className="check" key={m.id}>
                  <input
                    type="checkbox"
                    checked={m.active}
                    onChange={(e) =>
                      act("music", { id: m.id, active: e.target.checked })
                    }
                  />
                  {m.title}
                  <audio controls src={"/music/" + m.id + ".wav"} />
                </label>
              ))}
            {tab === "Pricing" && (
              <form
                className="form admin-pricing"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  if (Number(f.get("peak_end")) <= Number(f.get("peak_start"))) {
                    setPricingError("Peak end must be later than peak start.");
                    return;
                  }
                  setPricingError("");
                  act(
                    "pricing",
                    Object.fromEntries(
                      Array.from(f.entries()).map(([k, v]) => [
                        k,
                        Math.round(
                          Number(v) * (k.startsWith("peak_") ? 1 : 100),
                        ),
                      ]),
                    ),
                  );
                }}
              >
                <p>Enter amounts in rupees and hours in IST (24-hour clock).</p>
                <div className="admin-filters">
                {Object.entries(data.pricing)
                  .filter(([k]) => k !== "id")
                  .map(([k, v]) => (
                    <label key={k}>
                      {k.charAt(0).toUpperCase() + k.slice(1).replaceAll("_", " ")}{" "}
                      {k.startsWith("peak_") ? "(hour IST)" : "(₹)"}
                      <input
                        type="number"
                        min={k === "base" ? 0.01 : k === "peak_end" ? 1 : 0}
                        max={k === "peak_start" ? 23 : k === "peak_end" ? 24 : 100000}
                        step={k.startsWith("peak_") ? 1 : 0.01}
                        name={k}
                        defaultValue={
                          Number(v) / (k.startsWith("peak_") ? 1 : 100)
                        }
                        required
                      />
                    </label>
                  ))}
                </div>
                {pricingError && <p className="error" role="alert">{pricingError}</p>}
                <div className="dialog-actions">
                  <button type="reset" className="btn light" onClick={() => setPricingError("")}>Cancel edits</button>
                  <button className="btn primary" disabled={saving}>Save pricing</button>
                </div>
              </form>
            )}
          </> : !failed && <div className="admin-skeleton" role="status">
            <span>Loading admin data…</span><i /><i /><i />
          </div>}
        </section>
      </div>
      <ConfirmDialog request={confirmation} close={() => setConfirmation(null)} />
    </div>
  );
}
