"use client";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
} from "lucide-react";
import { defaults, demoCheckout, istDay, money, quote } from "@/lib/common";
import { api, message } from "./client";
const iso = (day: string, h: number) =>
  new Date(
    day + "T" + String(h).padStart(2, "0") + ":00:00+05:30",
  ).toISOString();
const shift = (day: string, n: number) =>
  new Date(Date.parse(day + "T12:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
const label = (h: number) => (h % 12 || 12) + ":00 " + (h < 12 ? "AM" : "PM");
export default function Calendar() {
  const [today, setToday] = useState(""),
    [day, setDay] = useState(""),
    [week, setWeek] = useState(""),
    [hour, setHour] = useState<number | null>(null),
    [minutes, setMinutes] = useState(60),
    [custom, setCustom] = useState(false),
    [extras, setExtras] = useState({
      premium: false,
      memory: false,
      feature: false,
    }),
    [data, setData] = useState<{
      pricing: typeof defaults;
      busy: { starts_at: string; ends_at: string; status: string }[];
      now: number;
      preview: boolean;
    } | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = istDay();
    setToday(d);
    setDay(d);
    setWeek(d);
  }, []);
  useEffect(() => {
    if (!day) return;
    let active = true;
    setData(null);
    setHour(null);
    setError("");
    const get = () =>
      api("calendar?day=" + day)
        .then((x) => {
          if (active) setData(x);
        })
        .catch((e) => {
          if (active) setError(message(e));
        });
    get();
    const t = setInterval(get, 30000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [day]);
  const p = data?.pricing ?? defaults;
  function availability(h: number) {
    if (!data) return "Loading";
    const s = Date.parse(iso(day, h));
    if (s <= data.now) return "Past";
    const overlap = data.busy.find(
      (b) =>
        Date.parse(b.starts_at) < s + minutes * 60000 &&
        Date.parse(b.ends_at) > s,
    );
    return overlap
      ? overlap.status === "held"
        ? "Held"
        : "Booked"
      : "Available";
  }
  const blocked = (h: number) => availability(h) !== "Available";
  const lastDay = today ? shift(today, 365) : "";
  const amount = hour == null ? 0 : quote(iso(day, hour), minutes, p, extras);
  async function book() {
    if (hour == null || blocked(hour)) return;
    setBusy(true);
    setError("");
    try {
      const choice = {
        start: iso(day, hour),
        minutes,
        ...extras,
        expected: amount,
      };
      sessionStorage.setItem("wishhour-choice", JSON.stringify(choice));
      const b = await api("reserve", choice);
      location.href = "/checkout/" + b.id;
    } catch (e) {
      if ((e as any).status === 401) location.href = "/login?next=booking";
      else setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="calendar">
      <div className="calendar-main">
        <div className="cal-title">
          <h3>
            <CalendarDays size={19} />
            {week &&
              new Date(week + "T12:00Z").toLocaleDateString("en-IN", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
          </h3>
          <div className="arrows">
            <button
              aria-label="Previous week"
              disabled={week <= today}
              onClick={() => {
                const w = shift(week, -7) < today ? today : shift(week, -7);
                setWeek(w);
                setDay(w);
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              aria-label="Next week"
              disabled={!week || shift(week, 7) > lastDay}
              onClick={() => {
                const w = shift(week, 7);
                setWeek(w);
                setDay(w);
              }}
            >
              <ChevronRight size={16} />
            </button>
            <label className="datepick" aria-label="Choose another date">
              <CalendarDays size={16} />
              <input
                type="date"
                aria-label="Choose date"
                min={today}
                max={lastDay}
                value={day}
                onChange={(e) => {
                  if (e.target.value >= today && e.target.value <= lastDay) {
                    setWeek(e.target.value);
                    setDay(e.target.value);
                  }
                }}
              />
            </label>
          </div>
        </div>
        <div className="dates">
          {week &&
            Array.from({ length: 7 }, (_, i) => {
              const d = shift(week, i);
              return (
                <button
                  key={d}
                  disabled={d > lastDay}
                  aria-pressed={d === day}
                  className={d === day ? "selected" : ""}
                  onClick={() => setDay(d)}
                >
                  <small>
                    {new Date(d + "T12:00Z").toLocaleDateString("en-IN", {
                      weekday: "short",
                      timeZone: "UTC",
                    })}
                  </small>
                  <strong>{d.slice(-2)}</strong>
                </button>
              );
            })}
        </div>
        <div className="hour-title">
          <h4>Start time</h4>
          <span>
            <i /> Available <i className="busy-dot" /> Unavailable
          </span>
        </div>
        <div className="hours">
          {day &&
            Array.from({ length: 24 }, (_, h) => (
              <button
                key={h}
                disabled={blocked(h)}
                aria-label={label(h) + ", " + availability(h)}
                title={availability(h)}
                className={hour === h ? "selected" : ""}
                onClick={() => setHour(h)}
              >
                {label(h)}
                {["Booked", "Held"].includes(availability(h)) && (
                  <small>{availability(h)}</small>
                )}
              </button>
            ))}
        </div>
      </div>
      <aside className="booking-summary">
        <div className="eyebrow">
          <Clock3 size={14} /> YOUR SPOTLIGHT
        </div>
        <h3>{hour === null ? "Choose your hour" : label(hour) + " IST"}</h3>
        <p>
          {hour === null
            ? "Select a date and time to start planning their birthday."
            : new Date(iso(day, hour)).toLocaleDateString("en-IN", {
                dateStyle: "full",
                timeZone: "Asia/Kolkata",
              })}
        </p>
        <fieldset className="duration">
          <legend>Spotlight duration</legend>
          <div className="duration-options">
            <button
              type="button"
              aria-pressed={!custom}
              onClick={() => {
                setCustom(false);
                setMinutes(60);
              }}
            >
              1 hour
            </button>
            <button
              type="button"
              aria-pressed={custom}
              onClick={() => setCustom(true)}
            >
              Custom duration
            </button>
          </div>
          {custom && (
            <label>
              Duration in minutes
              <input
                type="number"
                min="60"
                max="10080"
                value={minutes || ""}
                onChange={(e) =>
                  setMinutes(
                    Math.min(10080, Math.max(0, Number(e.target.value))),
                  )
                }
              />
              <small>60 minutes to 7 days. Extra minutes are prorated.</small>
            </label>
          )}
        </fieldset>
        {Object.entries({
          premium: "Royal theme",
          memory: "Permanent memory",
          feature: "Public homepage feature",
        }).map(([k, t]) => (
          <label className="check" key={k}>
            <input
              type="checkbox"
              checked={extras[k as keyof typeof extras]}
              onChange={(e) => setExtras({ ...extras, [k]: e.target.checked })}
            />
            {t}
            <small>+{money(p[k as keyof typeof extras])}</small>
          </label>
        ))}
        <div className="total">
          <span>Total {hour !== null && <small>· {minutes} min</small>}</span>
          <strong>{hour === null ? "—" : money(amount)}</strong>
        </div>
        {hour !== null && (
          <details className="quote-detail">
            <summary>Price details</summary>
            <p>
              Base · {money(p.base)} per hour
              <br />
              Weekend · +{money(p.weekend)} per hour
              <br />
              Peak · +{money(p.peak)} per hour ({p.peak_start}:00–{p.peak_end}
              :00 IST)
            </p>
            <small>
              Each minute uses the applicable rate. Selected add-ons are charged
              once.
            </small>
          </details>
        )}
        {hour !== null && data && blocked(hour) && (
          <p className="notice">
            This duration overlaps an unavailable time. Choose a different start
            or duration.
          </p>
        )}
        {hour !== null &&
          data &&
          Date.parse(iso(day, hour)) - data.now <= 7200000 && (
            <p className="notice">
              The buyer editor is closed for this hour. Guest wishes are still
              available.
            </p>
          )}
        <button
          className="btn primary"
          disabled={
            busy ||
            hour === null ||
            minutes < 60 ||
            !Number.isInteger(minutes) ||
            blocked(hour)
          }
          onClick={book}
        >
          {busy ? "Reserving…" : demoCheckout ? "Continue to demo checkout" : "Continue to checkout"}{" "}
          <ArrowRight size={15} />
        </button>
        {demoCheckout && <small>Demo booking · ₹0 charged. The selected time is reserved on this calendar.</small>}
        {data?.preview && (
          <small>Preview calendar · connect services to book.</small>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </aside>
    </div>
  );
}
