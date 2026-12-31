import { useEffect, useRef, useState } from "react";
import type { Change } from "../../lib/studioModel";
import { ShowArt } from "./Board";
import { EditorIcon } from "./EditorIcon";

export type Phase = "" | "busy" | "done";

/** The one Publish button. It floats in when something differs from what visitors see. */
export function PublishPill({ phase, count, failed, preview, onPublish, onRetry }: {
  phase: Phase; count: number;
  /** A draft did not reach the database. */
  failed: boolean; preview: boolean; onPublish: () => void; onRetry: () => void;
}) {
  const state = phase || (failed ? "failed" : count ? "dirty" : "clean");
  // Keep the last words while the pill floats away.
  const last = useRef(count);
  useEffect(() => { if (count) last.current = count; }, [count]);
  const number = count || last.current;
  return <div className="pill" data-state={state} role="status" inert={state === "clean"}>
    {state === "busy" ? <><span className="ring" aria-hidden="true" />Publishing</>
      : state === "done" ? <><EditorIcon name="tick" />{preview ? "Published in this preview" : "Live on your site"}</>
        : state === "failed" ? <><span>Not saved yet</span><button type="button" onClick={onRetry}>Retry save</button></>
          : <><span>{number} {number === 1 ? "change" : "changes"}</span><button type="button" onClick={onPublish}>Publish</button></>}
  </div>;
}

/** What Publish is about to send. Untick anything that should wait. */
export function PublishDialog({ changes, errors, onUndo, onFix, onCancel, onPublish }: {
  changes: Change[];
  /** What went wrong last time, by change. */
  errors: Map<string, string>;
  onUndo: (change: Change) => void; onFix: (change: Change) => void; onCancel: () => void; onPublish: (keys: string[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => { dialog.current?.showModal(); }, []);
  const picked = changes.filter(change => !change.problem && !skipped.has(change.key));
  const today = new Date().toDateString();
  return <dialog ref={dialog} className="review" aria-labelledby="review-title" onClose={onCancel}
    onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
    <h2 id="review-title">{errors.size ? "Some changes didn’t go through" : "Ready to publish?"}</h2>
    <ul>{changes.map(change => {
      const error = errors.get(change.key), older = change.updated && new Date(change.updated).toDateString() !== today;
      return <li key={change.key}>
        <label><input type="checkbox" disabled={!!change.problem} checked={picked.includes(change)} onChange={event => {
          const next = new Set(skipped);
          if (event.target.checked) next.delete(change.key); else next.add(change.key);
          setSkipped(next);
        }} />
          <span className="thumb">{change.show ? <ShowArt show={change.show} sizes="40px" /> : <EditorIcon name={change.kind === "site" ? "text" : "grid"} />}</span>
          <span className="review-text"><strong>{change.title}</strong><span>{change.detail}</span>
            {older && <span>Edited {new Date(change.updated!).toLocaleDateString(undefined, { dateStyle: "medium" })}</span>}
            {change.warning && <span className="review-warning">{change.warning}</span>}
            {(error || change.problem) && <span className="review-warning" role={error ? "alert" : undefined}>{error ?? change.problem!.hint}</span>}
          </span></label>
        {change.kind === "order" ? <button type="button" className="editor-text-button" aria-label={`Undo ${change.title}`} onClick={() => onUndo(change)}>Undo</button>
          : (change.problem || error) && <button type="button" className="editor-text-button" aria-label={`${change.problem?.label ?? "Open"}: ${change.title}`} onClick={() => onFix(change)}>{change.problem?.label ?? "Open"}</button>}
      </li>;
    })}</ul>
    <p className="field-hint">Visitors see it right away. Earlier versions stay in Drafts.</p>
    <div className="dialog-actions">
      <button type="button" className="editor-secondary-button" onClick={() => dialog.current?.close()}>Cancel</button>
      <button type="button" autoFocus className="admin-button" disabled={!picked.length} onClick={() => onPublish(picked.map(change => change.key))}>
        {picked.length === changes.length ? "Publish" : `Publish ${picked.length} of ${changes.length}`}</button>
    </div>
  </dialog>;
}
