"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import confetti from "canvas-confetti";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  Heart,
  PartyPopper,
  Volume2,
  VolumeX,
  Maximize,
  Flag,
  ArrowLeft,
} from "lucide-react";
import Link from "next/link";
import { api, message } from "./client";
import { when } from "@/lib/common";
type Show = {
  phase: "live" | "memory" | "countdown";
  name: string;
  age: number | null;
  now: number;
  start: number;
  end: number;
  message?: string;
  theme?: string;
  music?: string;
  wishes?: { id: string; author: string; body: string }[];
  photos?: string[];
};
const sample: Show = {
  phase: "live",
  name: "Mira",
  age: 24,
  now: 0,
  start: 0,
  end: 3600000,
  message:
    "Here’s to another year of late-night laughter, little adventures and making the ordinary feel special.",
  theme: "romantic",
  music: "candlelight",
  photos: ["/birthday.webp"],
  wishes: [
    {
      id: "a",
      author: "Anya",
      body: "The world is a little brighter with you in it. Happy birthday!",
    },
    {
      id: "b",
      author: "Kabir",
      body: "Saving the biggest slice for you. See you soon!",
    },
  ],
};
export default function Spotlight({
  slug,
  demo = false,
}: {
  slug?: string;
  demo?: boolean;
}) {
  const [show, S] = useState<Show | null>(demo ? sample : null),
    [tick, T] = useState(0),
    [error, E] = useState(""),
    [playing, P] = useState(false),
    [pulse, H] = useState(0),
    [report, R] = useState(false);
  const anchor = useRef(0),
    song = useRef<HTMLAudioElement>(null),
    reduced = useReducedMotion();
  function burst(kind: string) {
    if (kind === "heart") {
      H((v) => v + 1);
      return;
    }
    confetti({
      particleCount: 55,
      spread: 75,
      colors: ["#eb829e", "#ffe4b5", "#bb8bc4"],
      disableForReducedMotion: true,
    });
  }
  useEffect(() => {
    let stop = false,
      t: ReturnType<typeof setTimeout>;
    anchor.current = performance.now();
    async function sync() {
      let delay = 20000;
      try {
        const v: Show = await api("show?id=" + slug);
        if (stop) return;
        anchor.current = performance.now();
        T(0);
        S(v);
        E("");
        const edge =
          v.phase === "countdown"
            ? v.start
            : v.phase === "live"
              ? v.end
              : v.now + 20000;
        delay = Math.max(150, Math.min(20000, edge - v.now + 40));
      } catch (e) {
        if (stop) return;
        S(null);
        E(message(e));
        delay = 5000;
      }
      if (!stop) t = setTimeout(sync, delay);
    }
    if (!demo) sync();
    const clock = setInterval(() => T(performance.now() - anchor.current), 250);
    return () => {
      stop = true;
      clearInterval(clock);
      clearTimeout(t);
    };
  }, [slug, demo]);
  useEffect(() => {
    if (show?.phase !== "live") return;
    burst("confetti");
    if (demo) return;
    const d = createSupabaseBrowserClient();
    const channel = d
      .channel("spotlight-" + slug, { config: { private: true } })
      .on("broadcast", { event: "reaction" }, ({ payload }) => {
        if (payload.kind === "heart" || payload.kind === "confetti")
          burst(payload.kind);
      })
      .subscribe();
    return () => {
      void d.removeChannel(channel);
    };
  }, [show?.phase, slug, demo]);
  if (!show)
    return (
      <main className="stage waiting">
        <p>{error || "Opening your spotlight…"}</p>
        <Link href="/">WishHour home</Link>
      </main>
    );
  const phase = show.phase,
    secs = Math.max(0, Math.ceil((show.start - show.now - tick) / 1000)),
    elapsed = demo ? tick : show.now + tick - show.start,
    i = Math.max(0, Math.floor(elapsed / 6500)),
    photo = show.photos?.length
      ? show.photos[i % show.photos.length]
      : "/birthday.webp",
    wish = show.wishes?.length ? show.wishes[i % show.wishes.length] : null;
  async function react(kind: string) {
    try {
      if (demo) burst(kind);
      else await api("reaction", { id: slug, kind });
    } catch (e) {
      E(message(e));
    }
  }
  return (
    <main className={"stage theme-" + (show.theme ?? "cute")}>
      <AnimatePresence mode="wait">
        <motion.img
          key={photo}
          src={photo}
          className="stage-photo"
          alt=""
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.7 }}
        />
      </AnimatePresence>
      <div className="stage-scrim" />
      <div className="stage-nav">
        <Link href="/">
          <ArrowLeft size={16} /> WishHour
        </Link>
        <button
          aria-label="Toggle fullscreen"
          onClick={() => {
            if (document.fullscreenElement)
              document.exitFullscreen().catch((e) => E(message(e)));
            else
              document.documentElement
                .requestFullscreen?.()
                .catch((e) => E(message(e)));
          }}
        >
          <Maximize size={18} />
        </button>
      </div>
      <section className="stage-copy">
        <div className="eyebrow">
          {demo
            ? "Demo spotlight"
            : phase === "memory"
              ? "Birthday memory"
              : phase === "countdown"
                ? "The spotlight opens soon"
                : "Live birthday spotlight"}
          {show.age !== null &&
            phase !== "countdown" &&
            " · Turning " + show.age}
        </div>
        <h1>
          {phase === "countdown"
            ? "Counting down."
            : phase === "memory"
              ? "Thank you for celebrating"
              : "Happy birthday,"}
          <em>
            {show.name || "with love"}
            {phase === "live" ? "!" : "."}
          </em>
        </h1>
        {phase === "countdown" ? (
          <>
            <div className="count">
              {[
                Math.floor(secs / 86400),
                Math.floor(secs / 3600) % 24,
                Math.floor(secs / 60) % 60,
                secs % 60,
              ].map((v, i) => (
                <span key={i}>
                  {String(v).padStart(2, "0")}
                  <small>{["days", "hours", "min", "sec"][i]}</small>
                </span>
              ))}
            </div>
            <p>{when(new Date(show.start).toISOString())}</p>
          </>
        ) : (
          <>
            <p>
              {show.message ||
                "Today is yours. May every wish bring a little more joy."}
            </p>
            {wish && (
              <motion.blockquote
                key={wish.id}
                initial={{ opacity: 0, y: reduced ? 0 : 12 }}
                animate={{ opacity: 1, y: 0 }}
              >
                “{wish.body}” <cite>— {wish.author}</cite>
              </motion.blockquote>
            )}
          </>
        )}
      </section>
      {pulse > 0 && (
        <motion.div
          className="floating-heart"
          key={pulse}
          aria-hidden="true"
          initial={{ opacity: 1, y: 0 }}
          animate={{ opacity: 0, y: reduced ? 0 : -100 }}
          transition={{ duration: reduced ? 0 : 1.3 }}
        >
          <Heart fill="currentColor" size={34} />
        </motion.div>
      )}
      <div className="stage-tools">
        {phase === "live" && (
          <>
            <button onClick={() => react("heart")} aria-label="Send heart">
              <Heart size={19} />
              {pulse > 0 && pulse}
            </button>
            <button
              onClick={() => react("confetti")}
              aria-label="Send confetti"
            >
              <PartyPopper size={19} />
            </button>
          </>
        )}
        {show.music && phase !== "countdown" && (
          <>
            <audio ref={song} src={"/music/" + show.music + ".wav"} loop />
            <button
              aria-label={playing ? "Mute music" : "Play music"}
              onClick={async () => {
                try {
                  if (playing) song.current?.pause();
                  else await song.current?.play();
                  P(!playing);
                } catch {
                  E("Music could not play. Tap to try again.");
                }
              }}
            >
              {playing ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
          </>
        )}
        {!demo && phase !== "countdown" && (
          <button aria-label="Report content" onClick={() => R(!report)}>
            <Flag size={16} />
          </button>
        )}
      </div>
      {report && (
        <form
          className="report-form form"
          onSubmit={async (e) => {
            e.preventDefault();
            const reason = new FormData(e.currentTarget).get("reason");
            try {
              await api("report", { id: slug, reason });
              R(false);
              E("Your report was received.");
            } catch (e) {
              E(message(e));
            }
          }}
        >
          <label>
            Report this page
            <textarea name="reason" required minLength={3} maxLength={600} />
          </label>
          <div className="dialog-actions"><button type="button" className="btn light" onClick={() => R(false)}>Cancel</button><button className="btn primary">Send report</button></div>
        </form>
      )}
      {error && (
        <p className="stage-status" role="status">
          {error}
        </p>
      )}
    </main>
  );
}
