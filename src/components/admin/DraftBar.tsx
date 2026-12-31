import { hapticTick } from "../../lib/haptics";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import {
  deleteDraft, errorMessage, loadDraft, publishDraft, recoveryCandidate, recoveryKey, samePayload, writeDraft,
  type Draft, type Entity, type Payload,
} from "../../lib/editorDrafts";
import { changedFields } from "../../lib/editorPayloads";
import { ConfirmDialog } from "./ConfirmDialog";

/** What the rest of Studio can ask the open draft to do. */
export interface DraftHandle {
  /** Save now instead of waiting for the timer. Returns false if the draft could not be saved. */
  flush: () => Promise<boolean>;
  discard: () => void;
  unpublish: () => void;
}

/** Shows can be hidden again, and need artwork and a spot before they can be published. */
interface ShowControls {
  published: boolean;
  place: string;
  publicUrl: string;
  blocker: { label: string; hint: string } | null;
  fixBlocker: () => void;
}

interface DraftBarProps {
  ref?: Ref<DraftHandle>;
  show?: ShowControls;
  entity: Entity;
  id: string;
  account: string;
  payload: Payload;
  /** The published version, used to list what will change. */
  original: Payload;
  baseRevision: number;
  dirty: boolean;
  onRestore: (payload: Payload) => void;
  /** Put the published version back in the form. */
  onDiscard: () => void;
  onPublished: (revision: number, visible?: boolean) => Promise<void>;
  onPublishing?: (busy: boolean) => void;
  validate?: () => string | null;
}

function readLocal(key: string): Draft | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    const valid = value?.payload && typeof value.payload === "object" && !Array.isArray(value.payload)
      && Number.isInteger(value.base_revision) && Number.isInteger(value.revision);
    return valid ? value : null;
  } catch {
    return null; // Optional local recovery.
  }
}

/**
 * Saves a private draft while you type, and publishes it. Mount it with a key made of the entity, id and
 * revision, so every record starts fresh. Public pages never read draft data.
 */
export function DraftBar({
  ref, show, entity, id, account, payload, original, baseRevision, dirty,
  onRestore, onDiscard, onPublished, onPublishing, validate,
}: DraftBarProps) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [conflict, setConflict] = useState<Draft | null>(null);
  const [dialog, setDialog] = useState<"publish" | "unpublish" | "discard" | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const encoded = JSON.stringify(payload);
  const key = recoveryKey(account, entity, id);
  const base = useRef(baseRevision);
  /** Revision of the draft in the database. Zero means there is none. */
  const version = useRef(0);
  const pending = useRef<Promise<boolean> | null>(null);
  /** The form is about to show a draft that is already in the database. */
  const restoring = useRef(false);
  const latest = useRef({ encoded, dirty, onRestore });
  useEffect(() => { latest.current = { encoded, dirty, onRestore }; });

  const forget = useCallback(() => {
    try { localStorage.removeItem(key); } catch { /* Optional local recovery. */ }
  }, [key]);
  const remember = useCallback((text: string) => {
    try {
      localStorage.setItem(key, JSON.stringify({ payload: JSON.parse(text), base_revision: base.current, revision: version.current }));
    } catch { /* The cloud copy is the one that counts. */ }
  }, [key]);

  // Open the saved draft straight away, unless the published version has moved on since.
  useEffect(() => {
    let active = true;
    void loadDraft(entity, id).then((cloud) => {
      if (!active) return;
      version.current = cloud?.revision ?? 0;
      const draft = recoveryCandidate(readLocal(key), cloud);
      if (draft && (draft.base_revision !== base.current || latest.current.dirty)) {
        setConflict(draft);
        return;
      }
      if (draft) {
        restoring.current = !!cloud && samePayload(draft.payload, cloud.payload);
        latest.current.onRestore(draft.payload);
      }
      setReady(true);
    }).catch((cause) => {
      if (!active) return;
      setLoadFailed(true);
      setError(errorMessage(cause));
    });
    return () => { active = false; };
  }, [entity, id, key, attempt]);

  // One request at a time, always with the newest text.
  const queue = useCallback(async (send: (text: string) => Promise<void>) => {
    while (pending.current) await pending.current;
    const text = latest.current.encoded;
    const run = async () => {
      setBusy(true);
      setError("");
      try {
        await send(text);
        return true;
      } catch (cause) {
        setError(errorMessage(cause));
        return false;
      } finally {
        setSaved(text);
        setBusy(false);
        pending.current = null;
      }
    };
    return pending.current = run();
  }, []);
  const store = useCallback((extra: Payload = {}) => queue(async (text) => {
    version.current = await writeDraft(entity, id, { ...JSON.parse(text), ...extra }, base.current, version.current);
    remember(text);
  }), [entity, id, queue, remember]);
  const remove = useCallback(() => queue(async () => {
    if (version.current) await deleteDraft(entity, id, version.current);
    version.current = 0;
    forget();
  }), [entity, id, queue, forget]);
  // Undoing every edit leaves nothing to publish, so the draft goes too.
  const save = useCallback(() => latest.current.dirty ? store() : remove(), [store, remove]);

  const hasDraft = version.current > 0;
  const synced = ready ? !busy && !error && (saved === encoded || (!dirty && !hasDraft)) : !dirty;
  useEffect(() => {
    if (synced || conflict) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [synced, conflict]);

  useEffect(() => {
    if (!ready || busy || dialog) return;
    if (restoring.current) {
      restoring.current = false;
      if (dirty) { setSaved(encoded); return; }
    }
    if (saved === encoded || (!dirty && !version.current)) return;
    setError("");
    if (dirty) remember(encoded);
    const timer = setTimeout(() => void save(), 1000);
    return () => clearTimeout(timer);
  }, [encoded, dirty, ready, busy, dialog, saved, save, remember]);

  const publish = async (visible: boolean) => {
    setDialog(null);
    hapticTick();
    const issue = validate?.();
    if (issue) { setError(issue); return; }
    onPublishing?.(true);
    try {
      if (!(await store(show ? { is_published: visible } : {}))) return;
      setBusy(true);
      const row = await publishDraft(entity, id, version.current);
      version.current = 0;
      forget();
      setReady(false);
      await onPublished(Number(row.revision), show ? visible : undefined);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
      onPublishing?.(false);
    }
  };
  const discard = async () => {
    setDialog(null);
    if (!(await remove())) return;
    base.current = baseRevision;
    setReady(true);
    // With two versions to pick from, the form already shows the one to keep.
    if (conflict) { setConflict(null); setSaved(""); }
    else onDiscard();
  };
  const keepDraft = () => {
    if (!conflict) return;
    base.current = baseRevision;
    onRestore(conflict.payload);
    setConflict(null);
    setReady(true);
  };

  useImperativeHandle(ref, () => ({
    flush: async () => {
      if (synced) return true;
      return ready ? save() : false;
    },
    discard: () => setDialog("discard"),
    unpublish: () => setDialog("unpublish"),
  }), [synced, ready, save]);

  const isNew = baseRevision === 0;
  const live = show ? show.published : payload.is_published !== false;
  const action = show && !show.published ? "Publish show"
    : payload.is_published === false ? "Save as hidden" : "Publish changes";
  let status: string, hint: string;
  if (conflict) {
    const older = conflict.base_revision !== baseRevision;
    status = older ? "You have an older draft" : "You already have a draft";
    hint = older ? "The published version changed after this draft was saved. Pick the one to keep."
      : "It opened after you started typing. Pick the one to keep.";
  } else if (error) {
    status = error;
    hint = "";
  } else if (!ready) {
    status = "Opening…";
    hint = "";
  } else {
    status = dirty ? (synced ? "Draft saved" : "Saving…") : isNew ? "Nothing saved yet" : live ? "Published" : "Hidden";
    hint = show?.blocker?.hint ?? (dirty && !isNew && live ? "Visitors still see the previous version."
      : isNew || !live ? "Private until you publish." : "Edits save as you type.");
  }

  const changes = changedFields(original, payload);
  const newAddress = !isNew && live && original.slug !== payload.slug && !!original.slug;
  const dialogs: Record<NonNullable<typeof dialog>, { title: string; confirm: string; run: () => void; body: ReactNode }> = {
    publish: {
      title: action + "?", confirm: action, run: () => void publish(true),
      body: <div className="publish-review">
        {show && <><strong>{String(payload.title)}</strong><p>{show.place}</p></>}
        {!isNew && changes.length > 0 && <p>Changing: {changes.join(", ")}.</p>}
        {newAddress && <p>Links to the old address, “{String(original.slug)}”, will stop working.</p>}
        <p>{payload.is_published === false && !show ? "Visitors will no longer see this collection." : "Visitors see it as soon as it is saved. The previous version stays in Drafts."}</p>
      </div>,
    },
    unpublish: {
      title: "Unpublish this show?", confirm: "Unpublish", run: () => void publish(false),
      body: <div className="publish-review"><strong>{String(payload.title)}</strong>
        <p>It stays in your library and keeps its spot. Link previews may show it until the site finishes updating.</p></div>,
    },
    discard: {
      title: conflict ? "Discard this draft?" : isNew ? "Discard this new show?" : "Discard your changes?",
      confirm: "Discard", run: () => void discard(),
      body: isNew ? "The draft is deleted. It was never published." : "The published version stays as it is.",
    },
  };

  return <div className="draft-controls">
    <div className="save-info" role="status">
      <strong>{status}</strong>
      {hint && <span>{hint}</span>}
    </div>
    <div className="publish-actions">
      {loadFailed && <button type="button" className="editor-secondary-button" onClick={() => {
        setLoadFailed(false); setError(""); setAttempt(n => n + 1);
      }}>Retry</button>}
      {conflict && <>
        <button type="button" className="editor-text-button" onClick={() => setDialog("discard")}>Discard draft</button>
        <button type="button" className="admin-button" onClick={keepDraft}>Use my draft</button>
      </>}
      {ready && !conflict && <>
        {error && <button type="button" className="editor-secondary-button" disabled={busy} onClick={() => void save()}>Retry save</button>}
        {!show && dirty && <button type="button" className="editor-text-button" disabled={busy} onClick={() => setDialog("discard")}>Discard</button>}
        {show?.blocker
          ? <button type="button" className="admin-button" onClick={show.fixBlocker}>{show.blocker.label}</button>
          : show?.published && !dirty
            ? <a className="editor-secondary-button" href={show.publicUrl} target="_blank" rel="noreferrer">View on site ↗</a>
            : <button type="button" className="admin-button" disabled={busy || (!show && !dirty)} onClick={() => setDialog("publish")}>{action}</button>}
      </>}
    </div>
    {dialog && <ConfirmDialog title={dialogs[dialog].title} confirm={dialogs[dialog].confirm}
      onCancel={() => setDialog(null)} onConfirm={dialogs[dialog].run}>{dialogs[dialog].body}</ConfirmDialog>}
  </div>;
}
