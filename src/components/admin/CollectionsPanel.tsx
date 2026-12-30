import { useEffect, useState } from "react";
import type { Anime, Collection } from "../../content/ContentProvider";
import { collectionPositions, firstFreePosition, positionIsAvailable } from "../../lib/adminModel";
import { preferredCover } from "../../lib/covers";
import { collectionPayload, restoreCollection } from "../../lib/editorPayloads";
import { collectionPath } from "../../lib/publicNavigation";
import { DraftBar } from "./DraftBar";
import { Cover, Field, PositionPicker, SectionTitle, TextArea } from "./EditorControls";
import type { PanelProps } from "./SitePanel";

const newCollection = (id: string, sortOrder: number): Collection => ({
  id, slug: "", title: "", eyebrow: "Genre collection", description: "", coverImageUrl: "",
  sortOrder, isPublished: false, revision: 0,
});

/** Edit the collections next to Favorites. Remount it with `openId` to show a particular draft. */
export function CollectionsPanel({ anime, collections, openId, account, bar, onPublishing, onPublished, onError }: PanelProps & {
  anime: Anime[]; collections: Collection[]; openId?: string; onError: (message: string) => void;
}) {
  const shelves = collectionPositions(collections);
  const [form, setForm] = useState<Collection | null>(() => openId
    ? shelves.find(shelf => shelf.id === openId) ?? newCollection(openId, firstFreePosition(shelves)) : null);
  const [baseline, setBaseline] = useState(form);
  const show = (next: Collection) => { setForm(next); setBaseline(next); };

  useEffect(() => {
    const shelves = collectionPositions(collections);
    const current = shelves.find(shelf => shelf.id === form?.id);
    const updated = current && form === baseline && (current.revision ?? 0) > (form?.revision ?? 0) ? current : undefined;
    // The built-in catalog uses slugs as ids until the database answers.
    const missing = !form || (!current && !/^[0-9a-f]{8}-/i.test(form.id));
    const next = updated ?? (missing ? shelves[0] : undefined);
    if (next) { setForm(next); setBaseline(next); }
  }, [collections, form, baseline]);

  const choose = async (next: Collection) => {
    if (next.id === form?.id) return;
    if (bar.current && !(await bar.current.flush())) {
      onError("Your last changes to this collection aren’t saved yet. Retry the save before switching.");
      return;
    }
    show(next);
  };
  const thumbnail = (id: string) => {
    const first = anime.filter(item => item.collectionId === id).sort((a, b) => a.sortOrder - b.sortOrder)[0];
    return first && (preferredCover(first.slug, first.cardImageUrl, first.artworkLocked) ?? first.cardImageUrl);
  };
  const change = (patch: Partial<Collection>) => setForm(current => current && { ...current, ...patch });

  return <section className="admin-panel">
    <div className="mb-5 flex items-start justify-between gap-4">
      <SectionTitle title="Collections">Choose a shelf to edit, or create a new one.</SectionTitle>
      <button type="button" className="editor-secondary-button" onClick={() => void choose(newCollection(crypto.randomUUID(), firstFreePosition(shelves)))}>+ New collection</button>
    </div>
    <div className="collection-tabs">{shelves.map(shelf =>
      <button type="button" key={shelf.id} aria-pressed={form?.id === shelf.id} onClick={() => void choose(shelf)}>
        <Cover src={thumbnail(shelf.id)} title="" className="h-12 w-12 rounded-lg" /><span>{shelf.title}</span>
      </button>)}</div>
    {form && baseline && <form onSubmit={event => event.preventDefault()}>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="grid content-start gap-4">
          <Field label="Title" value={form.title} onChange={title => change({ title })} />
          <TextArea label="Description" rows={3} value={form.description} onChange={description => change({ description })} />
          <Field label="Web address" value={form.slug} onChange={slug => change({ slug })} hint={form.slug && "yahallo.me" + collectionPath(form.slug)} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPublished} onChange={event => change({ isPublished: event.target.checked })} />Show this collection to visitors</label>
        </div>
        <PositionPicker title="Order in the collection menu" cover={thumbnail(form.id)} currentId={form.id} value={form.sortOrder}
          items={shelves.map(shelf => ({ ...shelf, image: thumbnail(shelf.id) ?? "" }))} onChange={sortOrder => change({ sortOrder })} />
      </div>
      <DraftBar key={form.id + ":" + form.revision} ref={bar} entity="collections" id={form.id} account={account}
        payload={collectionPayload(form)} original={collectionPayload(baseline)} baseRevision={form.revision ?? 0}
        dirty={JSON.stringify(form) !== JSON.stringify(baseline)}
        onRestore={payload => setForm(current => current && restoreCollection(current, payload))} onDiscard={() => setForm(baseline)}
        validate={() => form.slug === "favorites" ? "That web address belongs to the homepage."
          : !positionIsAvailable(shelves, form.sortOrder, form.id) ? "Choose an available spot." : null}
        onPublishing={onPublishing} onPublished={async revision => { show({ ...form, revision }); await onPublished(); }} />
    </form>}
  </section>;
}
