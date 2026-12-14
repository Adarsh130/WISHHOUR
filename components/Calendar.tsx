"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
} from "lucide-react";
import { holdSlot } from "@/app/actions/booking";
import {
  demoCheckout,
  istDay,
  money,
  slotQuote,
  type SlotPricing,
} from "@/lib/common";
import { api, message } from "./client";

const iso = (day: string, hour: number) =>
  new Date(
    day + "T" + String(hour).padStart(2, "0") + ":00:00+05:30",
  ).toISOString();
const shift = (day: string, amount: number) =>
  new Date(Date.parse(day + "T12:00:00Z") + amount * 86400000)
    .toISOString()
    .slice(0, 10);
const label = (hour: number) =>
  (hour % 12 || 12) + ":00 " + (hour < 12 ? "AM" : "PM");
const defaultPricing: SlotPricing = { base: 49900, weekend_multiplier: 1.25 };

type CalendarData = {
  pricing: SlotPricing;
  busy: { starts_at: string; ends_at: string; status: string }[];
  blocked: string[];
  now: number;
  preview: boolean;
};

export default function Calendar() {
  const [today, setToday] = useState("");
  const [day, setDay] = useState("");
  const [week, setWeek] = useState("");
  const [hour, setHour] = useState<number | null>(null);
  const [data, setData] = useState<CalendarData | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const currentDay = istDay();
    setToday(currentDay);
    setDay(currentDay);
    setWeek(currentDay);

    const pendingStart = sessionStorage.getItem("wishhour-pending-slot");
    if (pendingStart) {
      const parsed = Date.parse(pendingStart);
      if (Number.isFinite(parsed)) {
        const ist = new Date(parsed + 330 * 60000);
        const pendingDay = ist.toISOString().slice(0, 10);
        const pendingHour = ist.getUTCHours();
        if (pendingDay >= currentDay && pendingDay <= shift(currentDay, 29)) {
          setDay(pendingDay);
          setWeek(pendingDay);
          setHour(pendingHour);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!day) return;
    let active = true;
    const refresh = () =>
      api("calendar?day=" + day)
        .then((result: CalendarData) => {
          if (active) {
            setLoadError("");
            setData(result);
          }
        })
        .catch((cause) => {
          if (active) setLoadError("We couldn’t refresh availability. " + message(cause));
        });

    setData(null);
    setLoadError("");
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [day, retry]);

  const pricing = data?.pricing ?? defaultPricing;
  const lastDay = today ? shift(today, 29) : "";

  function availability(selectedHour: number) {
    if (!data) return "Loading";
    const start = Date.parse(iso(day, selectedHour));
    if (start <= data.now) return "Past";
    if (data.blocked.some((slot) => Date.parse(slot) === start))
      return "Blocked";
    const booking = data.busy.find(
      (item) => Date.parse(item.starts_at) < start + 3600000 && Date.parse(item.ends_at) > start,
    );
    if (!booking) return "Available";
    return booking.status === "held" ? "Held" : "Booked";
  }

  async function book() {
    if (hour === null || !data || availability(hour) !== "Available" || busy)
      return;

    const start = iso(day, hour);
    setBusy(true);
    setError("");
    sessionStorage.setItem("wishhour-pending-slot", start);

    try {
      const result = await holdSlot(start);
      if (!result.ok) {
        setError(result.error);
        if (result.signIn) location.assign("/login?next=booking");
        else sessionStorage.removeItem("wishhour-pending-slot");
        return;
      }
      sessionStorage.removeItem("wishhour-pending-slot");
      location.assign("/checkout/" + result.booking.id);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  function selectDay(nextDay: string, moveWeek = true) {
    if (busy || nextDay === day) return;
    sessionStorage.removeItem("wishhour-pending-slot");
    if (moveWeek) setWeek(nextDay);
    setDay(nextDay);
    setData(null);
    setHour(null);
    setError("");
  }

  const amount = hour === null ? 0 : slotQuote(iso(day, hour), pricing);
  const unavailable = hour !== null && data && availability(hour) !== "Available";

  return (
    <div className="calendar">
      <div className="calendar-main">
        <div className="cal-title">
          <h3>
            <CalendarDays size={19} />
            {week &&
              new Date(week + "T12:00:00Z").toLocaleDateString("en-IN", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
          </h3>
          <div className="arrows">
            <button
              aria-label="Previous week"
              disabled={week <= today}
              onClick={() =>
                selectDay(shift(week, -7) < today ? today : shift(week, -7))
              }
            >
              <ChevronLeft size={16} />
            </button>
            <button
              aria-label="Next week"
              disabled={!week || shift(week, 7) > lastDay}
              onClick={() => selectDay(shift(week, 7))}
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
                onChange={(event) => {
                  if (
                    event.target.value >= today &&
                    event.target.value <= lastDay
                  )
                    selectDay(event.target.value);
                }}
              />
            </label>
          </div>
        </div>
        <div className="dates">
          {week &&
            Array.from({ length: 7 }, (_, index) => {
              const date = shift(week, index);
              return (
                <button
                  key={date}
                  disabled={date > lastDay}
                  aria-pressed={date === day}
                  className={date === day ? "selected" : ""}
                  onClick={() => selectDay(date, false)}
                >
                  <small>
                    {new Date(date + "T12:00:00Z").toLocaleDateString("en-IN", {
                      weekday: "short",
                      timeZone: "UTC",
                    })}
                  </small>
                  <strong>{date.slice(-2)}</strong>
                </button>
              );
            })}
        </div>
        <div className="hour-title">
          <h4>Start time · IST</h4>
          <span>
            <i /> Available <i className="busy-dot" /> Unavailable
          </span>
        </div>
        {loadError && (
          <div role="alert" className="notice">
            {loadError} <button onClick={() => setRetry(v => v + 1)}>Retry</button>
          </div>
        )}
        {data && !loadError && !Array.from({length: 24}, (_, i) => availability(i)).includes("Available") && (
          <div role="status" className="notice">
            No hours left on this date.{" "}
            {day < lastDay && <button onClick={() => selectDay(shift(day, 1))}>See next day →</button>}
          </div>
        )}
        <div className="hours">
          {day &&
            Array.from({ length: 24 }, (_, selectedHour) => {
              const status = availability(selectedHour);
              const unavailable = status !== "Available";
              return (
                <button
                  key={selectedHour}
                  disabled={unavailable || busy}
                  aria-label={label(selectedHour) + ", " + status}
                  title={status}
                  className={hour === selectedHour ? "selected" : ""}
                  aria-pressed={hour === selectedHour}
                  onClick={() => {
                    sessionStorage.removeItem("wishhour-pending-slot");
                    setError("");
                    setHour(selectedHour);
                  }}
                >
                  {label(selectedHour)}
                  {["Booked", "Held", "Blocked"].includes(status) && (
                    <small>{status}</small>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      <aside className="booking-summary">
        <div className="eyebrow">
          <Clock3 size={14} /> Your spotlight
        </div>
        <h3>{hour === null ? "Choose your hour" : label(hour) + " IST"}</h3>
        <p>
          {hour === null
            ? "Select a date and one-hour start time."
            : new Date(iso(day, hour)).toLocaleDateString("en-IN", {
                dateStyle: "full",
                timeZone: "Asia/Kolkata",
              })}
        </p>
        <div className="total">
          <span>Total for one hour</span>
          <strong>{hour === null || !data || unavailable ? "—" : money(amount)}</strong>
        </div>
        {unavailable && <p role="alert">This hour is no longer available. Choose another start time.</p>}
        {hour !== null && data && !unavailable && (
          <details className="quote-detail">
            <summary>Price details</summary>
            <p>
              Base price · {money(pricing.base)}
              <br />
              Weekend multiplier · {pricing.weekend_multiplier}×
            </p>
            <small>
              Weekend pricing applies to Saturday and Sunday in India Standard
              Time.
            </small>
          </details>
        )}
        {demoCheckout && (
          <small>
            Demo checkout · ₹0 charged. You’ll have 20 minutes to confirm your
            hour.
          </small>
        )}
        {hour !== null && !unavailable &&
          data &&
          <p className="notice" role="status">
            {Date.parse(iso(day, hour)) - data.now <= 7200000
              ? "Guest wishes only. Choose a later hour to add your own photos and birthday message."
              : "Add your photos and message after confirmation. Editing closes two hours before the start."}
            </p>
        }
        {data?.preview && (
          <small>Preview calendar · connect Supabase to hold a slot.</small>
        )}
        <button
          className="btn primary"
          disabled={
            busy ||
            !!loadError ||
            hour === null ||
            !data ||
            data.preview ||
            availability(hour) !== "Available"
          }
          onClick={book}
        >
          {busy ? "Holding hour…" : "Hold this hour"}
          <ArrowRight size={15} />
        </button>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </aside>
    </div>
  );
}
