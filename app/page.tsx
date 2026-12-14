import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  Heart,
  ImagePlus,
  Music2,
  Play,
  Sparkles,
  Star,
} from "lucide-react";
import { Nav, Footer } from "@/components/Shell";
import Calendar from "@/components/Calendar";
import { demoCheckout } from "@/lib/common";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function Home() {
  let base = 49900,
    features: { name: string; slug: string }[] = [];
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const d = db();
    const [p, f] = await Promise.all([
      d
        .from("settings")
        .select("value")
        .eq("key", "booking_base_price_paise")
        .maybeSingle(),
      d
        .from("pages")
        .select("name,slug,bookings!inner(status,starts_at,ends_at,feature)")
        .eq("status", "approved")
        .eq("hidden", false)
        .eq("bookings.status", "confirmed")
        .eq("bookings.feature", true)
        .lte("bookings.starts_at", new Date().toISOString())
        .gt("bookings.ends_at", new Date().toISOString())
        .limit(3),
    ]);
    if (typeof p.data?.value === "number" && p.data.value > 0)
      base = p.data.value;
    features = f.data ?? [];
  }
  return (
    <>
      <Nav />
      <main>
        <section className="hero">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="dash" /> The birthday spotlight
              </div>
              <h1>
                Their hour.
                <br />
                Their <em>spotlight.</em>
                <Sparkles className="headline-star" strokeWidth={1.35} />
              </h1>
              <p>
                Turn their birthday into a live celebration with photos, music
                and wishes from their favourite people.
              </p>
              <div className="buttons">
                <Link className="btn primary" href="#book">
                  <CalendarDays size={17} /> Book a spotlight{" "}
                  <ArrowRight size={16} />
                </Link>
                <Link className="btn light" href="/demo">
                  <Play size={14} /> Watch demo
                </Link>
              </div>
              <Link className="studio-entry" href="/studio"><ImagePlus size={17}/> Add photos & write a wish <ArrowRight size={14}/></Link>
              <div className="hero-note">
                <Clock3 size={14} /> From ₹{base / 100} per hour <i />
                {demoCheckout ? "Demo · ₹0 charged" : "Made for sharing"}
              </div>
            </div>
            <Link
              href="/demo"
              className="preview"
              aria-label="Play Mira's birthday demo"
            >
              <div className="photo-frame">
                <img
                  src="/birthday.webp"
                  alt="Cherry-topped birthday cake with a glowing candle"
                />
                <span className="preview-tag">
                  <i /> Spotlight preview
                </span>
                <div className="preview-bottom">
                  <div>
                    <small>A birthday spotlight</small>
                    <h2>Mira’s birthday</h2>
                  </div>
                  <span className="play">
                    <Play size={20} fill="currentColor" />
                  </span>
                </div>
              </div>
              <div className="caption">
                <Music2 size={14} /> Candlelight Waltz{" "}
                <span className="soundbars">▂▅▃▇▅▂</span>
                <span className="caption-end">WishHour Studio</span>
              </div>
              <span className="sticker">
                <Heart size={28} fill="currentColor" strokeWidth={1.5} />
              </span>
            </Link>
          </div>
        </section>
        <section className="wrap book-block" id="book">
          <div className="section-head">
            <div>
              <div className="eyebrow">
                <CalendarDays size={14} /> Booking calendar
              </div>
              <h2>
                Find their birthday hour<span>.</span>
              </h2>
            </div>
            <span className="timezone">
              <Clock3 size={14} /> India Standard Time (IST)
            </span>
          </div>
          <Calendar />
        </section>
        <section id="how" className="wrap lower">
          <div className="eyebrow">How it works</div>
          <h2>From a date to a surprise.</h2>
          <div className="steps">
            {[
              [
                CalendarDays,
                "Book their time",
                "Choose a one-hour slot in IST. Book more than two hours ahead to add your own photos and message.",
              ],
              [
                ImagePlus,
                "Make it personal",
                "Add photos, write a message and invite friends to leave wishes.",
              ],
              [
                Star,
                "Share the reveal",
                "Send the private link and watch the celebration together.",
              ],
            ].map(([I, t, s]) => {
              const Icon = I as typeof Star;
              return (
                <article key={String(t)}>
                  <Icon />
                  <h3>{String(t)}</h3>
                  <p>{String(s)}</p>
                </article>
              );
            })}
          </div>
        </section>
        {features.length > 0 && (
          <section className="wrap lower">
            <h2>In the spotlight</h2>
            {features.map((f) => (
              <Link className="featured-spotlight" key={f.slug} href={"/live/" + f.slug}>
                <span>{f.name}’s birthday</span> <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </section>
        )}
        <section id="pricing" className="wrap lower pricing">
          <div>
            <div className="eyebrow">Pricing</div>
            <h2>One hour, from ₹{base / 100}.</h2>
            <p>
              Includes 15 photos, guest wishes, music and a seven-day memory.
              The calendar shows weekend pricing before you book.
            </p>
          </div>
          <Link className="btn primary" href="#book">
            See available times <ArrowRight size={16} />
          </Link>
        </section>
        <section id="faq" className="wrap lower">
          <div className="eyebrow">FAQ</div>
          <h2>A few things to know.</h2>
          {[
            [
              "Can friends contribute from abroad?",
              "Yes. Anyone with the guest link can send a photo and wish. All start times are shown in India Standard Time.",
            ],
            [
              "When can I edit the page?",
              "After booking confirmation, you can edit until two hours before the booked start. Guest wishes stay open until the celebration ends.",
            ],
            [
              "What happens after the spotlight?",
              "The same private link opens a read-only memory for seven days.",
            ],
            [
              "Can I cancel my booking?",
              "Cancel from My bookings at least 24 hours before the start for a full refund.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </main>
      <Footer />
    </>
  );
}
