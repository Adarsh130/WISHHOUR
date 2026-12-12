"use client";
import { useEffect, useState } from "react";
import { api, message } from "./client";
import { when, money } from "@/lib/common";
export default function Admin() {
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
  }, []);
  async function act(action: string, body: unknown) {
    try {
      await api(action, body);
      M("Saved.");
      await load();
    } catch (e) {
      M(message(e));
    }
  }
  return (
    <>
      <p role="status">{msg}</p>
      {data ? (
        <>
          <div className="tabs">
            {[
              "Moderation",
              "Bookings",
              "Refunds",
              "Reports",
              "Pricing",
              "Music",
            ].map((t) => (
              <button
                className={t === tab ? "selected" : ""}
                key={t}
                onClick={() => T(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="panel form">
            {tab === "Moderation" && (
              <>
                {!data.pages.length &&
                  !data.wishes.length &&
                  !data.media.length && <p>The moderation queue is clear.</p>}
                {["pages", "wishes", "media"].flatMap((table) =>
                  data[table].map((item: any) => (
                    <article className="queue" key={item.id}>
                      <small>{table}</small>
                      {item.url && (
                        <img src={item.url} alt="Photo awaiting review" />
                      )}
                      <h3>
                        {item.name || item.author}
                        {item.age != null ? " · " + item.age : ""}
                      </h3>
                      <p>{item.message || item.body}</p>
                      <div className="buttons">
                        {["approved", "rejected"].map((status) => (
                          <button
                            key={status}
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
                    </article>
                  )),
                )}
              </>
            )}
            {tab === "Bookings" &&
              data.bookings.map((b: any) => (
                <p key={b.id}>
                  {b.is_demo && "Demo · "}{when(b.starts_at)} · {money(b.amount)} · {b.status}{" "}
                  <small>{b.id}</small>
                </p>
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
