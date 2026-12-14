"use client";
import { useEffect, useState } from "react";
import { api, message } from "./client";
import { when, money } from "@/lib/common";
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
export default function Admin() {
  const [booking, setBooking] = useState("");
  const [filter, setFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  function openTab(tab: string, bookingId = "") {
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
      M(message(e));
    }
  }
  useEffect(() => {
    load();
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function act(action: string, body: unknown) {
    setSaving(true);
    try {
      await api(action, body);
      M("Saved.");
      await load();
    } catch (e) {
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
  return (
    <>
      <p role="status">{msg}</p>
      {data ? (
        <>
          <div className="tabs">
            {[
              "Moderation",
              "Photos",
              "Wishes",
              "Bookings",
              "Refunds",
              "Reports",
              "Pricing",
              "Music",
            ].map((t) => (
              <button
                className={t === tab ? "selected" : ""}
                key={t}
                aria-pressed={t === tab}
                onClick={() =>
                  openTab(
                    t,
                    gallery && ["Photos", "Wishes"].includes(t) ? booking : "",
                  )
                }
              >
                {t}{" "}
                {t === "Photos"
                  ? photos.length
                  : t === "Wishes"
                    ? wishes.length + content.pages.length
                    : t === "Moderation"
                      ? pending.length
                      : ""}
              </button>
            ))}
          </div>
          <div className="panel form">
            {(gallery || tab === "Moderation") && (
              <>
                <div className="buttons">
                  {gallery && (
                    <>
                      <label>
                        Celebration
                        <select
                          value={booking}
                          onChange={(e) => setBooking(e.target.value)}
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
                  <button className="btn light" onClick={() => void load()}>
                    Refresh
                  </button>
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
                          · {item.status}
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
                                onClick={() =>
                                  act("moderate", {
                                    table,
                                    id: item.id,
                                    revision: item.revision,
                                    status,
                                  })
                                }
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
            {tab === "Bookings" &&
              data.bookings.map((b: any) => (
                <article className="queue" key={b.id}>
                  <p>
                    {b.is_demo && "Demo · "}
                    {when(b.starts_at)} · {money(b.amount)} · {b.status}
                  </p>
                  <small>{b.id}</small>
                  {pages.some((p) => p.id === b.id) && (
                    <div className="buttons">
                      <button
                        className="btn light"
                        onClick={() => openTab("Photos", b.id)}
                      >
                        Photos ({photos.filter((m) => m.page === b.id).length})
                      </button>
                      <button
                        className="btn light"
                        onClick={() => openTab("Wishes", b.id)}
                      >
                        Wishes (
                        {wishes.filter((w) => w.page === b.id).length +
                          content.pages.filter((p) => p.id === b.id).length}
                        )
                      </button>
                    </div>
                  )}
                </article>
              ))}
            {tab === "Refunds" && (
              <>
                <p>
                  Eligible cancellations and late captures enter the refund
                  queue automatically.
                </p>
                {data.refunds.map((r: any) => (
                  <p key={r.id}>
                    {money(r.amount)} · {r.status} · {r.id}{" "}
                    {r.status === "refund_due" && (
                      <button
                        className="btn light"
                        onClick={() => act("refund", { id: r.id })}
                      >
                        Process refund
                      </button>
                    )}
                  </p>
                ))}
              </>
            )}
            {tab === "Reports" &&
              (data.reports.length ? (
                data.reports.map((r: any) => (
                  <article key={r.id}>
                    <p>{r.reason}</p>
                    <small>
                      Page {r.page} · {when(r.created_at)}
                    </small>
                    <div className="buttons">
                      <a href={"/live/" + r.pages.slug} target="_blank">
                        Open reported page
                      </a>
                      <button
                        className="btn light"
                        onClick={() =>
                          act("visibility", {
                            id: r.page,
                            hidden: !r.pages.hidden,
                          })
                        }
                      >
                        {r.pages.hidden ? "Restore page" : "Hide page"}
                      </button>
                    </div>
                  </article>
                ))
              ) : (
                <p>No reports received.</p>
              ))}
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
                className="form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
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
                {Object.entries(data.pricing)
                  .filter(([k]) => k !== "id")
                  .map(([k, v]) => (
                    <label key={k}>
                      {k.replace("_", " ")}{" "}
                      {k.startsWith("peak_") ? "(hour IST)" : "(₹)"}
                      <input
                        type="number"
                        min={0}
                        step={k.startsWith("peak_") ? 1 : 0.01}
                        name={k}
                        defaultValue={
                          Number(v) / (k.startsWith("peak_") ? 1 : 100)
                        }
                        required
                      />
                    </label>
                  ))}
                <button className="btn primary">Save pricing</button>
              </form>
            )}
          </div>
        </>
      ) : (
        !msg && <p>Loading administration…</p>
      )}
    </>
  );
}
