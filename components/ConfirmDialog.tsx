"use client";

import { useEffect, useRef } from "react";

export type Confirmation = {
  title: string;
  detail: string;
  confirm: () => void;
};

export default function ConfirmDialog({ request, close }: {
  request: Confirmation | null;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (request && !element.open) element.showModal();
    if (!request && element.open) element.close();
  }, [request]);
  return (
    <dialog ref={dialog} className="confirm-dialog" aria-labelledby="confirm-title"
      aria-describedby="confirm-detail" onCancel={event => {
        event.preventDefault();
        close();
      }}>
      {request && <>
        <h2 id="confirm-title">{request.title}</h2>
        <p id="confirm-detail">{request.detail}</p>
        <div className="dialog-actions">
          <button type="button" className="btn light" autoFocus onClick={close}>Cancel</button>
          <button type="button" className="btn primary" onClick={() => {
            close();
            request.confirm();
          }}>{request.title}</button>
        </div>
      </>}
    </dialog>
  );
}
