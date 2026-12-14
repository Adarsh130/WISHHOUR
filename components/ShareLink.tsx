"use client";

import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export default function ShareLink({ path, title, hint }: {
  path: string;
  title: string;
  hint: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(""), 3500);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    if (!input.current) return;
    try {
      await navigator.clipboard.writeText(input.current.value);
      setStatus("Copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus("Select and copy the link above.");
    }
  }

  return (
    <div className="share-link">
      <Link href={path}>{title} ↗</Link>
      <p>{hint}</p>
      <div>
        <input ref={input} aria-label={title} readOnly value={location.origin + path}
          onFocus={event => event.target.select()} />
        <button type="button" onClick={copy} aria-label={"Copy " + title}>
          {status === "Copied" ? <Check size={16}/> : <Copy size={16}/>}
          {status === "Copied" ? status : "Copy"}
        </button>
      </div>
      <span role="status">{status}</span>
    </div>
  );
}
