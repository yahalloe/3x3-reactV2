import { useEffect, useRef, type ReactNode } from "react";

export function ConfirmDialog({ title, children, confirm = "Continue", onCancel, onConfirm }: {
  title: string; children: ReactNode; confirm?: string; onCancel: () => void; onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const trigger = document.activeElement, dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); if (trigger instanceof HTMLElement) trigger.focus(); };
  }, []);
  return <dialog ref={ref} className="confirm" aria-labelledby="confirmation-title" onCancel={event => { event.preventDefault(); onCancel(); }}>
    <h2 id="confirmation-title">{title}</h2>
    <div className="confirm-body">{children}</div>
    <div className="dialog-actions">
      <button autoFocus type="button" className="editor-secondary-button" onClick={onCancel}>Cancel</button>
      <button type="button" className="admin-button" onClick={onConfirm}>{confirm}</button>
    </div>
  </dialog>;
}
