import type { Collection } from "../../content/ContentProvider";
import { label } from "../../lib/archiveLabels";
import { preferredCover } from "../../lib/covers";
import { collectionPath } from "../../lib/publicNavigation";
import { isHome, toSlug, type Problem, type Shelf, type Show } from "../../lib/studioModel";
import { DraftNote } from "./DraftNote";
import { Cover, Field, PositionPicker, TextArea } from "./EditorControls";
import { EditorIcon } from "./EditorIcon";

/** Names, web addresses and menu order of the shelves next to Favorites. */
export function CollectionsPanel({ shelves, shows, openId, problem, onOpen, onNew, onChange, onRetry, onKeep, onDiscard }: {
  shelves: Shelf[]; shows: Show[]; openId?: string; problem?: Problem;
  onOpen: (id: string) => void; onNew: () => void; onChange: (shelf: Shelf, patch: Partial<Collection>) => void;
  onRetry: () => void; onKeep: (shelf: Shelf) => void; onDiscard: (shelf: Shelf) => void;
}) {
  const others = shelves.filter(shelf => !(shelf.published && isHome(shelf.published)));
  const open = others.find(shelf => shelf.id === openId) ?? others[0];
  const thumbnail = (id: string) => {
    const first = shows.filter(show => show.form.collectionId === id && show.form.cardImageUrl).sort((a, b) => a.form.sortOrder - b.form.sortOrder)[0]?.form;
    return first && (preferredCover(first.slug, first.cardImageUrl, first.artworkLocked) ?? first.cardImageUrl);
  };
  const { form } = open ?? {};
  const change = (patch: Partial<Collection>) => onChange(open, patch);
  return <section className="page" aria-labelledby="collections-heading">
    <h1 id="collections-heading">Collections</h1>
    <p className="page-lead">The shelves next to Favorites, in the order of your site’s menu.</p>
    <div className="shelf-picker" role="group" aria-label="Choose a collection">
      {others.map(shelf => <button type="button" key={shelf.id} aria-pressed={open?.id === shelf.id} onClick={() => onOpen(shelf.id)}>
        <Cover src={thumbnail(shelf.id)} title="" /><span>{label(shelf.form) || "Untitled"}<small>{!shelf.published ? "New" : shelf.changes.length ? "Draft" : shelf.form.isPublished ? "" : "Hidden"}</small></span>
      </button>)}
      <button type="button" className="shelf-new" onClick={onNew}><EditorIcon name="plus" />New collection</button>
    </div>
    {open && form && <div key={open.id} className="card stack">
      <DraftNote item={open} onRetry={onRetry} onKeep={() => onKeep(open)} onDiscard={() => onDiscard(open)} />
      {open.draft && problem && problem.field !== "stale" && <p className="field-hint">{problem.hint}</p>}
      <Field label="Title" value={form.title} 
        onChange={title => change({ title, ...(!open.published && form.slug === toSlug(form.title) ? { slug: toSlug(title) } : {}) })} />
      <TextArea label="Introduction" value={form.description} onChange={description => change({ description })} />
      <Field label="Web address" value={form.slug} onChange={slug => change({ slug })} hint={form.slug && "yahallo.me" + collectionPath(form.slug)} />
      <label className="switch"><span>Show this collection to visitors<small>{form.isPublished ? "It is in the menu" : "Only you can see it"}</small></span>
        <input type="checkbox" role="switch" checked={form.isPublished} onChange={event => change({ isPublished: event.target.checked })} /></label>
      <PositionPicker title="Place in the menu" cover={thumbnail(open.id)} currentId={open.id} value={form.sortOrder}
        items={others.map(shelf => ({ id: shelf.id, title: label(shelf.form), sortOrder: shelf.form.sortOrder, image: thumbnail(shelf.id) ?? "" }))}
        onChange={sortOrder => change({ sortOrder })} />
    </div>}
  </section>;
}
