"use client";
import { useEffect, useState } from "react";
import { ImagePlus, X } from "lucide-react";

export default function PhotoPicker({
  files,
  onChange,
  limit,
  uploaded,
  disabled,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  limit: number;
  uploaded: number;
  disabled: boolean;
}) {
  const [error, setError] = useState("");
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const previews = files.map((file) => URL.createObjectURL(file));
    setUrls(previews);
    return () => previews.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  function add(selected: File[]) {
    if (!selected.length) return;
    if (
      selected.some(
        (f) =>
          !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
          f.size > 12 * 1024 * 1024,
      )
    ) {
      setError("Choose JPEG, PNG or WebP photos up to 12 MB each.");
      return;
    }
    const next = limit === 1 ? selected : [...files, ...selected];
    if (next.length + uploaded > limit) {
      setError(
        "This spotlight has room for " +
          (limit - uploaded) +
          " selected photos.",
      );
      return;
    }
    setError("");
    onChange(next);
  }
  return (
    <fieldset className="photo-picker" disabled={disabled}>
      <legend>
        {limit === 1 ? "Photo with your wish (optional)" : "Birthday photos"}{" "}
        <small>
          {files.length + uploaded} / {limit}
        </small>
      </legend>
      <label
        className="photo-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!disabled) add(Array.from(e.dataTransfer.files));
        }}
      >
        <ImagePlus size={27} />
        <strong>
          {files.length && limit === 1 ? "Replace photo" : "Choose photos"}
        </strong>
        <small>Choose or drop JPEG, PNG or WebP files up to 12 MB each.</small>
        <input
          type="file"
          multiple={limit > 1}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            add(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="photo-tray">
        {files.map((f, i) => (
          <figure key={i}>
            {urls[i] && <img src={urls[i]} alt={f.name} />}
            <button
              type="button"
              aria-label={"Remove " + f.name}
              onClick={() => {
                onChange(files.filter((_, j) => i !== j));
                setError("");
              }}
            >
              <X size={15} />
            </button>
            <figcaption>{f.name}</figcaption>
          </figure>
        ))}
      </div>
    </fieldset>
  );
}
