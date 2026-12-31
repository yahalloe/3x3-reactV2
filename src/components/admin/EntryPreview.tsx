import { useEffect, useRef } from "react";
import { label, notes } from "../../lib/archiveLabels";
import { preferredPortrait } from "../../lib/covers";
import type { Shelf, Show } from "../../lib/studioModel";
import { ShelfIcon } from "../ArchiveIcon";
import { OpinionText } from "../OpinionText";
import { SavedArtwork } from "../SavedArtwork";
import { EditorIcon } from "./EditorIcon";

/** The show as its page will present it, with links, spoilers and formatting working. */
export function EntryPreview({ show: { form }, shelf, onClose }: { show: Show; shelf?: Shelf; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const detail = form.detailImageUrl || form.cardImageUrl;
  const note = form.editorNote || notes[form.slug];
  return <dialog ref={dialog} className="page-preview" aria-label={`Preview of ${form.title || "this show"}`} onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
    <article>
      <button type="button" className="round" aria-label="Close preview" onClick={() => dialog.current?.close()}><EditorIcon name="close" /></button>
      <SavedArtwork sizes="320px" className="proof-art" title={form.title} focalX={form.focalX} focalY={form.focalY}
        sources={[preferredPortrait(form.slug, detail, form.artworkLocked) ?? detail, form.cardImageUrl]} />
      <div>
        {shelf && <p className="proof-shelf"><ShelfIcon slug={shelf.form.slug} />{label(shelf.form)}</p>}
        <h2>{form.title || "Untitled show"}</h2>
        {note && <section><h3>Archive note</h3><OpinionText text={note} /></section>}
        {form.synopsis && <section><h3>Synopsis</h3><p>{form.synopsis}</p></section>}
        {!!form.streamingProviders.length && <p className="capitalize">{form.streamingProviders.join(" · ")}</p>}
      </div>
    </article>
  </dialog>;
}
