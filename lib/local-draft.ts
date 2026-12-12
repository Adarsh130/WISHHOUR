export type SpotlightDraft = {
  name: string;
  age: string;
  message: string;
  photos: File[];
};

// Files stay in this browser until the buyer submits a confirmed booking.
export async function localDraft(
  action: "read" | "save" | "clear",
  value?: SpotlightDraft,
) {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open("wishhour-drafts", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("drafts");
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
  try {
    return await new Promise<SpotlightDraft | undefined>((resolve, reject) => {
      const tx = database.transaction(
        "drafts",
        action === "read" ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("drafts");
      const request =
        action === "read"
          ? store.get("spotlight")
          : action === "clear"
            ? store.delete("spotlight")
            : store.put(value, "spotlight");
      tx.oncomplete = () =>
        resolve(action === "read" ? request.result : undefined);
      tx.onabort = () =>
        reject(
          tx.error || new Error("Draft could not be saved on this device."),
        );
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    database.close();
  }
}
