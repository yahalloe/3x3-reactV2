import type { Shelf, SiteText } from "../../lib/studioModel";
import { EditorIcon } from "./EditorIcon";

/** How the draft of a section is doing, and what to do when it needs a decision. */
export function DraftNote({ item: { draft, stale, changes, published }, name, onRetry, onKeep, onDiscard }: {
  item: Shelf | SiteText; name?: string; onRetry: () => void; onKeep: () => void; onDiscard: () => void;
}) {
  if (!draft) return null;
  if (draft.state === "failed") return <div className="panel-note" role="alert"><p>{draft.error}</p>
    <button type="button" className="editor-text-button" onClick={onRetry}>Retry save</button></div>;
  if (stale) return <div className="panel-note" role="alert"><p>You have an older draft{name && " of " + name}. The published version changed after it was saved, so pick the one to keep.</p>
    <button type="button" className="editor-text-button" onClick={onKeep}>Use my draft</button>
    <button type="button" className="editor-text-button" onClick={onDiscard}>Discard draft</button></div>;
  if (published && !changes.length) return null;
  return <p className="draft-line"><span className="save-status" role="status" data-state={draft.state}>
    {draft.state === "saved" ? <><EditorIcon name="tick" />Draft saved</> : "Saving…"}</span>
    <button type="button" className="editor-text-button" onClick={onDiscard}>{published ? `Discard ${name ? "changes to " + name : "changes"}` : "Delete this draft"}</button></p>;
}
