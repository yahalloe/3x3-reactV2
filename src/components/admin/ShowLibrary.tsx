import { useState } from "react";
import type { Anime, Collection } from "../../content/ContentProvider";
import { firstFreePosition } from "../../lib/adminModel";
import { label } from "../../lib/archiveLabels";
import { preferredCover } from "../../lib/covers";
import type { SavedDraft } from "../../lib/editorDrafts";
import { hapticTick } from "../../lib/haptics";
import { Cover } from "./EditorControls";
import { ShelfBoard, type ShelfMove } from "./ShelfBoard";

type LibraryProps = {
  anime: Anime[];
  collections: Collection[];
  /** Saved drafts of shows, including shows that were never published. */
  drafts: SavedDraft[];
  /** The open show, when it has changes that may not be in `drafts` yet. */
  draftId?: string;
  /** Collection whose 3×3 is being rearranged. */
  arranging: string | null;
  onArrange: (collectionId: string | null) => void;
  onSaveOrder: (collectionId: string, moves: ShelfMove[]) => void;
  onSelect: (entry: Anime) => void;
  onDraft: (id: string) => void;
  onNew: (collectionId?: string) => void;
};

export function ShowLibrary({
  anime, collections, drafts, draftId, arranging, onArrange, onSaveOrder, onSelect, onDraft, onNew,
}: LibraryProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const search = query.trim().toLowerCase();
  const found = (...text: string[]) => text.some(value => value.toLowerCase().includes(search));
  const matches = anime.filter(show =>
    (!filter || show.collectionId === filter) && found(show.title, show.slug)
  );
  const drafted = new Set(drafts.map(draft => draft.entity_id));
  if (draftId) drafted.add(draftId);
  const unfinished = drafts
    .filter(draft => !anime.some(show => show.id === draft.entity_id))
    .map(({ entity_id, payload }) => ({
      id: entity_id, title: String(payload.title || "Untitled show"), slug: String(payload.slug ?? ""),
      cover: String(payload.card_image_url ?? ""), collectionId: String(payload.collection_id ?? ""),
    }))
    .filter(show => (!filter || show.collectionId === filter) && found(show.title, show.slug));
  const shelves = collections.map(c => ({ id:c.id, name:label(c), open:true }));
  // Entries whose parent has been trashed must remain editable.
  if (anime.some(show => !collections.some(c => c.id === show.collectionId))) {
    shelves.push({ id:"unassigned", name:"Other shows", open:false });
  }
  return <section className="show-library" aria-label="Show library">
    <div className="library-heading">
      <h2>Your shows <small>{anime.length}</small></h2>
      <button className="admin-button" type="button" onClick={()=>onNew()}>+ Add show</button>
    </div>
    <div className="library-search">
      <label>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" className="admin-input" aria-label="Search your shows" placeholder="Find a show" value={query} onChange={e=>setQuery(e.target.value)}/>
      </label>
      <select className="admin-input" aria-label="Filter by shelf" value={filter} onChange={e=>{hapticTick();setFilter(e.target.value);}}>
        <option value="">All shelves</option>
        {collections.map(c=><option key={c.id} value={c.id}>{label(c)}</option>)}
      </select>
    </div>
    {!matches.length && !unfinished.length && <p className="studio-caption" role="status">{anime.length ? "No matching shows." : "Add your first show to get started."}
      {(query || filter) && <button type="button" className="editor-text-button ml-3" onClick={()=>{setFilter("");setQuery("");}}>Clear filters</button>}
    </p>}
    {!!unfinished.length && <section className="library-shelf">
      <h3>Not published yet <small>{unfinished.length}</small></h3>
      <div className="library-posters">
        {unfinished.map(show=><button key={show.id} type="button" data-show-id={show.id} onClick={()=>onDraft(show.id)}>
          <span className="sr-only">Edit </span>
          <Cover src={show.cover} title=""/>
          <span className="library-name">{show.title}</span>
          <span className="library-badge">Draft</span>
        </button>)}
      </div>
    </section>}
    {shelves.map(shelf=>{
      const items = matches.filter(show => shelf.id === "unassigned"
        ? !collections.some(c=>c.id===show.collectionId) : show.collectionId===shelf.id
      ).sort((a,b)=>a.sortOrder-b.sortOrder);
      const whole = shelf.open && !search && (!filter || filter === shelf.id);
      if (!items.length && !whole) return null;
      const all = anime.filter(show => show.collectionId === shelf.id);
      const free = 9 - all.length;
      const board = whole && arranging === shelf.id;
      return <section key={shelf.id} className="library-shelf" data-shelf-id={shelf.id}>
        <h3><span>{shelf.name} <small>{shelf.open ? all.length + "/9" : items.length}</small></span>
          {whole && !board && items.length > 1 && <button type="button" className="editor-text-button"
            aria-label={"Rearrange " + shelf.name} onClick={()=>{hapticTick();onArrange(shelf.id);}}>Rearrange</button>}
        </h3>
        {board ? <ShelfBoard name={shelf.name} shows={items} onCancel={()=>onArrange(null)} onSave={moves=>onSaveOrder(shelf.id,moves)}/>
        : <div className="library-posters">
          {items.map(show=><button key={show.id} type="button" data-show-id={show.id} onClick={()=>onSelect(show)}>
            <span className="sr-only">Edit </span>
            <Cover src={preferredCover(show.slug,show.cardImageUrl,show.artworkLocked) ?? show.cardImageUrl} title=""/>
            <span className="library-name">{show.title}</span>
            {(!show.isPublished || drafted.has(show.id)) && <span className="library-badge">{drafted.has(show.id)?"Draft":"Hidden"}</span>}
          </button>)}
          {whole && firstFreePosition(all) >= 0 && <button type="button" className="library-add"
            aria-label={`Add a show to ${shelf.name}, ${free} ${free === 1 ? "spot" : "spots"} open`} onClick={()=>onNew(shelf.id)}>
            <span className="library-add-box" aria-hidden="true">+</span>
            <span className="library-name" aria-hidden="true">{free} {free === 1 ? "spot" : "spots"} open</span>
          </button>}
        </div>}
      </section>;
    })}
  </section>;
}
