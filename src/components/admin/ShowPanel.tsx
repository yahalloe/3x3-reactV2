import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { label } from "../../lib/archiveLabels";
import type { AnimeForm } from "../../lib/editorPayloads";
import { hapticTick } from "../../lib/haptics";
import { animeImportFields } from "../../lib/jikan";
import { toSlug, type Problem, type Shelf, type Show } from "../../lib/studioModel";
import { JikanAnimePicker } from "../JikanAnimePicker";
import { ArtworkChooser, Framing } from "./Artwork";
import { EditorIcon } from "./EditorIcon";
import { EntryPreview } from "./EntryPreview";
import { Field, InlineText, TextArea } from "./EditorControls";
import { NoteIdeas } from "./NoteIdeas";

const services = [["netflix", "Netflix"], ["crunchyroll", "Crunchyroll"]] as const;

type PanelActions = {
  onChange: (patch: Partial<AnimeForm>) => void; onShelf: (id: string) => void;
  onGo: (way: 1 | -1) => void; onClose: () => void; onRetry: () => void;
  onKeepDraft: () => void; onDiscard: () => void; onTrash: () => void;
};

/** One show next to the board. Everything typed here appears on the board straight away and saves itself. */
export function ShowPanel({ show, way, shelves, free, problem, focusTitle, onChange, onShelf, onGo, onClose, onRetry, onKeepDraft, onDiscard, onTrash }: PanelActions & {
  show?: Show;
  /** Which way the last flip went, so that the next show slides in from there. */
  way: number;
  shelves: Shelf[];
  /** Free spots on each shelf, by id. */
  free: Record<string, number>;
  problem?: Problem;
  /** A show added by hand starts with its title. */
  focusTitle?: boolean;
}) {
  const panel = useRef<HTMLElement>(null);
  const [replacing, setReplacing] = useState(false);
  const [more, setMore] = useState(false);
  const [preview, setPreview] = useState(false);
  const id = show?.id;
  const [shownId, setShownId] = useState(id);
  if (id !== shownId) { setShownId(id); setReplacing(false); setMore(false); }
  useEffect(() => {
    if (!id) return;
    panel.current?.scrollTo({ top: 0 });
    const title = focusTitle && panel.current?.querySelector<HTMLElement>("textarea[name=title]");
    (title || panel.current)?.focus({ preventScroll: true });
  }, [id, focusTitle]);

  // Pull the sheet down to close it on a phone.
  const pull = useRef<{ y: number; by: number } | null>(null);
  const drag = (event: PointerEvent<HTMLElement>) => {
    const sheet = panel.current?.parentElement;
    if (!sheet || !matchMedia("(max-width: 820px)").matches) return;
    if (event.type === "pointerdown") {
      if ((event.target as Element).closest("button")) return;
      pull.current = { y: event.clientY, by: 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
      sheet.style.transition = "none";
    } else if (pull.current && event.type === "pointermove") {
      pull.current.by = Math.max(0, event.clientY - pull.current.y);
      sheet.style.translate = `0 ${pull.current.by}px`;
    } else if (pull.current) {
      const { by } = pull.current;
      pull.current = null;
      sheet.style.transition = sheet.style.translate = "";
      if (by > 90 && event.type === "pointerup") onClose();
    }
  };
  if (!show) return <section ref={panel} className="panel" tabIndex={-1} aria-label="Edit show"><p role="status" className="panel-opening">Opening…</p></section>;

  const { form, published, draft } = show;
  const fix = () => {
    if (!problem) return;
    if (problem.field === "artwork") setReplacing(true);
    if (problem.field === "slug") setMore(true);
    requestAnimationFrame(() => {
      const field = panel.current?.querySelector<HTMLElement>({ title: "textarea[name=title]", artwork: ".chooser :is(button, input)", slug: "input[name=slug]",
        shelf: "[data-field=shelf] button:enabled", stale: ".panel-note button" }[problem.field]);
      field?.scrollIntoView({ block: "center" });
      field?.focus({ preventScroll: true });
    });
  };
  const failed = draft?.state === "failed";
  const status: ReactNode = failed ? "Not saved" : draft ? draft.state === "saved" ? <><EditorIcon name="tick" />Draft saved</> : "Saving…"
    : published?.isPublished ? "On your site" : "Hidden";

  return <section ref={panel} className="panel" tabIndex={-1} aria-label={published ? "Edit show" : "Add a show"}>
    <header className="panel-top" onPointerDown={drag} onPointerMove={drag} onPointerUp={drag} onPointerCancel={drag}>
      <button type="button" className="round" aria-label="Previous show" onClick={() => onGo(-1)}><EditorIcon name="left" /></button>
      <button type="button" className="round" aria-label="Next show" onClick={() => onGo(1)}><EditorIcon name="right" /></button>
      <span className="save-status" role="status" data-state={draft?.state}>{status}</span>
      <button type="button" className="round" aria-label="Close" onClick={onClose}><EditorIcon name="close" /></button>
    </header>
    <div key={show.id} className="panel-body" data-way={way}>
      {failed && <div className="panel-note" role="alert"><p>{draft.error}</p><button type="button" className="editor-text-button" onClick={onRetry}>Retry save</button></div>}
      {!failed && show.stale && <div className="panel-note" role="alert"><p>You have an older draft. The published version changed after it was saved, so pick the one to keep.</p>
        <button type="button" className="editor-text-button" onClick={onKeepDraft}>Use my draft</button>
        <button type="button" className="editor-text-button" onClick={onDiscard}>Discard draft</button></div>}
      {!failed && problem && problem.field !== "stale" && (draft || !published) && <div className="panel-note"><p>{problem.hint}</p>
        <button type="button" className="editor-text-button" onClick={fix}>{problem.label}</button></div>}

      {form.cardImageUrl ? <Framing form={form} published={published} onChange={onChange} replacing={replacing} onReplace={() => setReplacing(!replacing)} />
        : !replacing && <button type="button" className="frame frame-empty" onClick={() => setReplacing(true)}><EditorIcon name="picture" />Choose artwork</button>}
      {replacing && <ArtworkChooser form={form} onChange={onChange} />}

      <InlineText name="title" label="Title" className="panel-title" value={form.title}
        onChange={title => onChange({ title, ...(!published && form.slug === toSlug(form.title) ? { slug: toSlug(title) } : {}) })} />
      <div className="stack-tight">
        <TextArea name="note" label="Archive note" placeholder="What made this one stay with you?" value={form.editorNote} onChange={editorNote => onChange({ editorNote })} />
        <NoteIdeas slug={form.slug} note={form.editorNote} update={editorNote => {
          onChange({ editorNote });
          requestAnimationFrame(() => {
            const note = panel.current?.querySelector<HTMLTextAreaElement>("textarea[name=note]");
            note?.focus();
            note?.setSelectionRange(note.value.length, note.value.length);
          });
        }} />
      </div>
      <TextArea label="Synopsis" value={form.synopsis} onChange={synopsis => onChange({ synopsis })} />
      <fieldset><legend className="editor-label">Where to watch</legend>
        <div className="chips">{services.map(([service, name]) => {
          const on = form.streamingProviders.includes(service);
          return <button key={service} type="button" aria-pressed={on} onClick={() => {
            hapticTick();
            onChange({ streamingProviders: on ? form.streamingProviders.filter(item => item !== service) : [...form.streamingProviders, service] });
          }}>{name}</button>;
        })}</div>
      </fieldset>
      <fieldset data-field="shelf"><legend className="editor-label">Shelf</legend>
        <div className="chips">{shelves.map(shelf => {
          const here = shelf.id === form.collectionId;
          return <button key={shelf.id} type="button" aria-pressed={here} disabled={!here && !free[shelf.id]} onClick={() => { if (!here) { hapticTick(); onShelf(shelf.id); } }}>
            {label(shelf.form)}{!shelf.form.isPublished && " (hidden)"}{!here && !free[shelf.id] && <small>Full</small>}</button>;
        })}</div>
      </fieldset>
      {published && <label className="switch"><span>Show on your site<small>{form.isPublished ? "Visitors can see it" : "Only you can see it. It keeps its spot."}</small></span>
        <input type="checkbox" role="switch" checked={form.isPublished} onChange={event => { hapticTick(); onChange({ isPublished: event.target.checked }); }} /></label>}
      <details className="fold" open={more} onToggle={event => setMore(event.currentTarget.open)}>
        <summary>More settings</summary>
        <div className="stack">
          <Field name="slug" label="Web address" value={form.slug} required={false} onChange={slug => onChange({ slug })}
            hint={published?.isPublished && published.slug !== form.slug
              ? `Links to yahallo.me/anime/${published.slug} will stop working once you publish.`
              : form.slug && "yahallo.me/anime/" + form.slug} />
          <div><p className="editor-label">Replace from the catalog</p>
            <JikanAnimePicker onSelect={entry => onChange({ ...animeImportFields(entry), artworkLocked: false, focalX: 50, focalY: 50 })} /></div>
        </div>
      </details>
      <div className="panel-actions">
        <button type="button" onClick={() => setPreview(true)}>Preview its page</button>
        {published?.isPublished && <a href={"/anime/" + published.slug} target="_blank" rel="noreferrer">View on site ↗</a>}
        {draft && <button type="button" onClick={onDiscard}>{published ? "Discard changes" : "Delete this draft"}</button>}
        {published && <button type="button" onClick={onTrash}>Move to Trash</button>}
      </div>
    </div>
    {preview && <EntryPreview show={show} shelf={shelves.find(shelf => shelf.id === form.collectionId)} onClose={() => setPreview(false)} />}
  </section>;
}
