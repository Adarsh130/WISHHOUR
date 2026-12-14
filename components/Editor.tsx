"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import ConfirmDialog, { type Confirmation } from "./ConfirmDialog";
import PhotoPicker from "./PhotoPicker";
import ShareLink from "./ShareLink";
import { when } from "@/lib/common";
import { localDraft, type SpotlightDraft } from "@/lib/local-draft";
import { api, message, pay } from "./client";
async function compressed(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12 * 1024 * 1024
  )
    throw Error("Choose JPEG, PNG or WebP photos under 12 MB.");
  const img = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((ok, fail) =>
      canvas.toBlob(
        (b) =>
          b && b.size <= 2097152 ? ok(b) : fail(Error("Photo is too large.")),
        "image/webp",
        0.8,
      ),
    );
  } finally {
    img.close();
  }
}
export default function Editor({
  id = "",
  guest = false,
  draft = false,
}: {
  id?: string;
  draft?: boolean;
  guest?: boolean;
}) {
  const [data, D] = useState<any>(),
    [files, P] = useState<File[]>([]),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [done, S] = useState(false),
    [tip, T] = useState(25);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [savedDraft, setSavedDraft] = useState<SpotlightDraft>();
  const [name, setName] = useState(""),
    [age, setAge] = useState(""),
    [wish, setWish] = useState("");
  function useDraft(value: SpotlightDraft) {
    setName(value.name);
    setAge(value.age);
    setWish(value.message);
    P(value.photos);
  }
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const saved = guest
          ? undefined
          : await localDraft("read").catch(() => undefined);
        const result = draft
          ? {}
          : await api((guest ? "guest" : "editor") + "?id=" + id);
        if (!active) return;
        setSavedDraft(saved);
        D(result);
        if (draft && saved) useDraft(saved);
        else {
          setName(result.page?.name ?? "");
          setAge(String(result.page?.age ?? ""));
          setWish(result.page?.message ?? "");
        }
      } catch (e) {
        if (active) M(message(e));
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [guest, id, draft]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    B(true);
    M("");
    const f = new FormData(e.currentTarget);
    try {
      if (draft) {
        const value = { name, age, message: wish, photos: files };
        await localDraft("save", value);
        setSavedDraft(value);
        S(true);
        M(
          "Saved on this device. After booking, choose “Use my saved draft” in the editor to send it for review.",
        );
        return;
      }
      if (!guest) {
        if (files.length + data.media.length > 15)
          throw Error("Choose at most 15 photos in total.");
        await api("save", {
          id,
          name: f.get("name"),
          age: f.get("age") ? Number(f.get("age")) : null,
          message: f.get("message"),
          theme: f.get("theme"),
          music_id: f.get("music") || null,
          consent: true,
        });
      }
      const upload = async (file?: File) => {
        const body = new FormData();
        body.set("id", id);
        body.set("mode", guest ? "guest" : "buyer");
        body.set("consent", "true");
        if (guest) {
          body.set("author", String(f.get("name")));
          body.set("body", String(f.get("message")));
        }
        if (file) body.set("photo", await compressed(file), "photo.webp");
        await api("content", body);
      };
      if (guest) await upload(files[0]);
      else
        for (const [index, file] of files.entries()) {
          M(`Uploading photo ${index + 1} of ${files.length}…`);
          await upload(file);
          P((current) => current.filter((x) => x !== file));
        }
      S(true);
      M(
        guest
          ? "Your wish has been sent for review."
          : "Your page has been saved for moderation.",
      );
    } catch (e) {
      M(message(e));
      if (!guest && !draft)
        api("editor?id=" + id)
          .then(D)
          .catch(() => {});
    } finally {
      B(false);
    }
  }
  if (!data) return msg ? <div className="panel form narrow">
    <p role="alert">Couldn’t open this form. {msg}</p>
    <button className="btn light" onClick={() => location.reload()}>Try again</button>
  </div> : <p role="status">Opening form…</p>;
  if (guest && !data.open) return <p>Contributions have closed.</p>;
  if (
    !done && !draft &&
    !guest &&
    Date.parse(data.page.bookings.starts_at) - data.now <= 7200000
  )
    return (
      <div className="panel form narrow">
        <h2>Page editing has closed.</h2>
        {data.now < Date.parse(data.page.bookings.ends_at) && <>
        <p>
          Buyer edits close two hours before the start. Friends can add a wish
          and photo until the spotlight ends.
        </p>
        <Link href={"/wish/" + data.page.guest_slug}>
          Open guest wish page →
        </Link>
        </>}
        <Link href="/dashboard">My bookings</Link>
      </div>
    );
  if (done)
    return (
      <div className="panel form narrow">
        <h2>
          {draft
            ? "Draft saved."
            : guest
              ? "Wish received."
              : "Photos & wish submitted."}
        </h2>
        <p role="status">{msg}</p>
        {draft ? (
          <div className="buttons">
            <Link className="btn primary" href="/#book">
              Choose a birthday slot
            </Link>
            <button className="btn light" onClick={() => S(false)}>
              Edit draft
            </button>
          </div>
        ) : guest ? (
          data.tipsEnabled ? (
            <>
              <label>
                Optional tip in rupees
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={tip}
                  onChange={(e) => T(Number(e.target.value))}
                />
              </label>
              <button
                className="btn light"
                onClick={async () => {
                  try {
                    await pay(
                      await api("tip", { id, amount: Math.round(tip * 100) }),
                      () =>
                        M(
                          "Thank you. Your payment has been submitted for verification.",
                        ),
                    );
                  } catch (e) {
                    M(message(e));
                  }
                }}
              >
                Leave a voluntary tip
              </button>
              <small>Your wish goes through the same review either way.</small>
            </>
          ) : null
        ) : (
          <>
            {!data.page.hidden && <>
              <ShareLink path={"/wish/" + data.page.guest_slug} title="Open guest wish form"
                hint="Invite friends to send a photo and a wish."/>
              <ShareLink path={"/live/" + data.page.slug} title="Open private spotlight"
                hint={"Send to the birthday person. Starts " + when(data.page.bookings.starts_at) + "."}/>
            </>}
            <Link className="btn light" href="/dashboard">My bookings</Link>
          </>
        )}
      </div>
    );
  const p = data.page ?? {};
  return (
    <form className="panel form composer" onSubmit={submit}>
      {draft && (
        <p>
          Start here before booking. Save your photos and wish on this device,
          then add them to your booked spotlight.
        </p>
      )}
      {!guest && !draft && (
        <div className="booking-next">
          <strong>Booking confirmed · {when(p.bookings.starts_at)}</strong>
          <p>Edit until {when(new Date(Date.parse(p.bookings.starts_at) - 7200000).toISOString())}.
            {" "}Only approved photos and wishes appear in the spotlight.</p>
        </div>
      )}
      {!draft && !guest && savedDraft && (
        <button
          className="btn light"
          type="button"
          disabled={busy}
          onClick={() => {
            if (savedDraft.photos.length + data.media.length > 15) {
              M("Remove some saved photos before using this draft.");
              return;
            }
            useDraft(savedDraft);
            M("Draft added to the form. Submit when you’re ready.");
          }}
        >
          Use my saved draft
        </button>
      )}
      {draft && savedDraft && (
        <button
          type="button"
          className="draft-clear"
          onClick={() => setConfirmation({
            title: "Delete saved draft",
            detail: "This clears the photos and birthday wish saved on this device.",
            confirm: async () => {
              try {
                await localDraft("clear");
                setSavedDraft(undefined);
                setName("");
                setAge("");
                setWish("");
                P([]);
                M("Draft deleted.");
              } catch (e) {
                M(message(e));
              }
            },
          })}
        >
          Delete saved draft
        </button>
      )}
      {guest && <div>
        <h2>{data.name ? "A birthday wish for " + data.name : "Write your wish"}</h2>
        <p>Your wish will appear once it’s approved. You can add one photo.</p>
      </div>}
      <label>
        {guest ? "Your name" : "Birthday person’s name"}
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          required
        />
      </label>
      {!guest && (
        <label>
          Age (optional)
          <input
            type="number"
            name="age"
            value={age}
            onChange={(e) => setAge(e.target.value)}
            min="0"
            max="125"
          />
        </label>
      )}
      <label>
        {guest ? "Your wish" : "Your birthday wish"}
        <textarea
          required={guest}
          name="message"
          value={wish}
          onChange={(e) => setWish(e.target.value)}
          placeholder="What memory or birthday wish would make them smile?"
          maxLength={guest ? 600 : 1600}
          rows={4}
        />
        <small className="wish-count">
          {wish.length} / {guest ? 600 : 1600}
        </small>
      </label>
      <PhotoPicker
        files={files}
        onChange={P}
        limit={guest ? 1 : 15}
        uploaded={data.media?.length ?? 0}
        disabled={busy}
      />
      {!guest && !draft && (
        <>
          <label>
            Theme
            <select name="theme" defaultValue={p.theme}>
              {[
                "cute",
                "romantic",
                "funny",
                ...(p.bookings.premium ? ["royal"] : []),
              ].map((t) => (
                <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
              ))}
            </select>
          </label>
          <label>
            Music
            <select name="music" defaultValue={p.music_id ?? ""}>
              <option value="">No music</option>
              {data.music.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {!guest && !draft && data.media.length > 0 && (
        <div className="photo-list">
          {data.media.map((m: any) => (
            <div key={m.id}>
              <img src={m.url} alt="Uploaded birthday photo" />
              <small>{m.status}</small>
              <button
                type="button"
                disabled={busy}
                className="btn light"
                onClick={() => setConfirmation({
                  title: "Remove photo",
                  detail: "This photo will be removed from your spotlight.",
                  confirm: async () => {
                    B(true);
                    try {
                      await api("remove-photo", { id: m.id });
                      D(await api("editor?id=" + id));
                      M("Photo removed.");
                    } catch (e) {
                      M(message(e));
                    } finally {
                      B(false);
                    }
                  },
                })}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      {!draft && (
        <div className="consent">
          <label className="check"><input required type="checkbox" /> I have permission to share this content and agree to the terms.</label>
          <Link href="/terms" target="_blank">Read the terms</Link>
        </div>
      )}
      <button className="btn primary" disabled={busy}>
        {busy
          ? "Saving…"
          : draft
            ? "Save draft on this device"
            : guest
              ? "Send my wish for review"
              : "Submit photos & wish for review"}
      </button>
      <p role="status">{msg}</p>
      <ConfirmDialog request={confirmation} close={() => setConfirmation(null)} />
    </form>
  );
}
