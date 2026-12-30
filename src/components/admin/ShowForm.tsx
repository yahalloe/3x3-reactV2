import type { ReactNode } from "react";
import type { Anime, Collection } from "../../content/ContentProvider";
import { firstFreePosition } from "../../lib/adminModel";
import { preferredCover } from "../../lib/covers";
import type { AnimeForm } from "../../lib/editorPayloads";
import { animeImportFields } from "../../lib/jikan";
import { JikanAnimePicker } from "../JikanAnimePicker";
import { ArtworkPicker } from "./ArtworkPicker";
import { Field, PositionPicker, TextArea } from "./EditorControls";
import { EntryPreview } from "./EntryPreview";
import { NoteIdeas } from "./NoteIdeas";

export const showSteps = ["details", "artwork", "placement", "preview"] as const;
export type ShowStep = typeof showSteps[number];

const services = [["netflix", "Netflix"], ["crunchyroll", "Crunchyroll"]] as const;
const toSlug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The fields of one show, one step at a time. The form itself lives in Admin, next to its draft. */
export function ShowForm({ form, published, step, anime, collections, onChange, onStep, onRearrange }: {
  form: AnimeForm;
  /** The saved version, or undefined for a new show. */
  published?: AnimeForm;
  step: ShowStep;
  anime: Anime[];
  collections: Collection[];
  onChange: (patch: Partial<AnimeForm>) => void;
  onStep: (step: ShowStep) => void;
  onRearrange: (collectionId: string) => void;
}) {
  const shelf = collections.find(c => c.id === form.collectionId);
  const onShelf = anime.filter(show => show.collectionId === form.collectionId);
  // New shows are guided through the steps. Later edits go straight to a tab.
  const next = (to: ShowStep, text: string) => !published &&
    <button type="button" className="editor-secondary-button" onClick={() => onStep(to)}>{text}</button>;
  const catalog: ReactNode = <details key={form.id} open={!published} className="import-panel">
    <summary>{published ? "Replace from catalog" : "Find a show"}</summary>
    <JikanAnimePicker onSelect={entry => onChange({ ...animeImportFields(entry), artworkLocked: false, focalX: 50, focalY: 50 })} />
  </details>;

  return <>
    {/* Kept in the page so a catalog search survives a look at another step. */}
    <div hidden={step !== "details"} className="entry-form">
      <div className="grid gap-4">
        {!published && catalog}
        <Field name="title" label="Title" value={form.title} required={false} onChange={title =>
          onChange({ title, ...(!published && form.slug === toSlug(form.title) ? { slug: toSlug(title) } : {}) })} />
        <TextArea name="note" label="Archive note" placeholder="What made this one stay with you?" rows={4} value={form.editorNote} onChange={editorNote => onChange({ editorNote })} />
        <NoteIdeas slug={form.slug} note={form.editorNote} update={editorNote => {
          onChange({ editorNote });
          requestAnimationFrame(() => {
            const note = document.querySelector<HTMLTextAreaElement>("#editor-anime textarea[name=note]");
            note?.focus();
            note?.setSelectionRange(note.value.length, note.value.length);
          });
        }} />
        <TextArea label="Synopsis" rows={3} value={form.synopsis} onChange={synopsis => onChange({ synopsis })} />
        <fieldset>
          <legend className="editor-label">Where to watch</legend>
          <div className="flex flex-wrap gap-x-6">{services.map(([id, name]) =>
            <label key={id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.streamingProviders.includes(id)} onChange={event => onChange({
              streamingProviders: event.target.checked ? [...form.streamingProviders, id] : form.streamingProviders.filter(item => item !== id),
            })} />{name}</label>)}</div>
        </fieldset>
        <Field name="slug" label="Web address" value={form.slug} required={false} onChange={slug => onChange({ slug })}
          hint={published?.isPublished && published.slug !== form.slug
            ? `Links to yahallo.me/anime/${published.slug} will stop working once you publish.`
            : form.slug && "yahallo.me/anime/" + form.slug} />
        {published && catalog}
        {next("artwork", "Choose artwork →")}
      </div>
      <EntryPreview form={form} shelf={shelf} library={anime} />
    </div>
    {step === "artwork" && <div className="artwork-step grid gap-6">
      <ArtworkPicker key={form.id + ":" + form.slug} slug={form.slug} title={form.title} value={form} onChange={onChange} />
      {next("placement", "Choose a spot →")}
    </div>}
    {step === "placement" && <>
      <label className="editor-label">Collection<select className="admin-input mt-1.5" value={form.collectionId} onChange={event => {
        const collectionId = event.target.value;
        onChange({ collectionId, sortOrder: firstFreePosition(anime.filter(show => show.collectionId === collectionId), form.id) });
      }}>
        <option value="" disabled>Select a collection</option>
        {collections.map(c => <option key={c.id} value={c.id}>{c.title}{c.isPublished ? "" : " (hidden)"} · {anime.filter(show => show.collectionId === c.id).length}/9</option>)}
      </select></label>
      {shelf && <PositionPicker cover={form.cardImageUrl} currentId={form.id} value={form.sortOrder} onChange={sortOrder => onChange({ sortOrder })}
        items={onShelf.map(show => ({ ...show, image: preferredCover(show.slug, show.cardImageUrl, show.artworkLocked) ?? show.cardImageUrl }))}>
        {onShelf.length > 1 && <button type="button" className="editor-text-button" onClick={() => onRearrange(shelf.id)}>Rearrange this shelf</button>}
      </PositionPicker>}
      {next("preview", "Preview show →")}
    </>}
    {step === "preview" && <EntryPreview expanded form={form} shelf={shelf} library={anime} />}
  </>;
}
