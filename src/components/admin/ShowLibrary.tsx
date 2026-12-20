import { useState } from "react";
import type { Anime, Collection } from "../../content/ContentProvider";
import { label } from "../../lib/archiveLabels";
import { preferredCover } from "../../lib/covers";
import { editorTick } from "../../lib/editorHaptics";
import { Cover } from "./EditorControls";

type LibraryProps = {
  anime: Anime[];
  collections: Collection[];
  onSelect: (entry: Anime) => void;
  onNew: () => void;
  draftId?: string;
};

export function ShowLibrary({ anime, collections, onSelect, onNew, draftId }: LibraryProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const search = query.trim().toLowerCase();
  const matches = anime.filter(show =>
    (!filter || show.collectionId === filter) &&
    [show.title, show.slug].some(text => text.toLowerCase().includes(search))
  );
  const shelves = collections.map(c => ({ id:c.id, name:label(c) }));
  // Entries whose parent has been trashed must remain editable.
  if (anime.some(show => !collections.some(c => c.id === show.collectionId))) {
    shelves.push({ id:"unassigned", name:"Other shows" });
  }
  return <section className="show-library" aria-label="Show library">
    <div className="library-heading">
      <h2>Your shows <small>{anime.length}</small></h2>
      <button className="admin-button" type="button" onClick={onNew}>+ Add show</button>
    </div>
    <div className="library-search">
      <label>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" className="admin-input" aria-label="Search your shows" placeholder="Find a show" value={query} onChange={e=>setQuery(e.target.value)}/>
      </label>
      <select className="admin-input" aria-label="Filter by shelf" value={filter} onChange={e=>{editorTick();setFilter(e.target.value);}}>
        <option value="">All shelves</option>
        {collections.map(c=><option key={c.id} value={c.id}>{label(c)}</option>)}
      </select>
    </div>
    {!matches.length && <p className="studio-caption" role="status">{anime.length ? "No matching shows." : "Add your first show to get started."}
      {(query || filter) && <button type="button" className="editor-text-button ml-3" onClick={()=>{setFilter("");setQuery("");}}>Clear filters</button>}
    </p>}
    {shelves.map(shelf=>{
      const items = matches.filter(show => shelf.id === "unassigned"
        ? !collections.some(c=>c.id===show.collectionId) : show.collectionId===shelf.id
      ).sort((a,b)=>a.sortOrder-b.sortOrder);
      if (!items.length) return null;
      return <section key={shelf.id} className="library-shelf">
        <h3>{shelf.name} <small>{items.length}</small></h3>
        <div className="library-posters">
          {items.map(show=><button key={show.id} type="button" data-show-id={show.id} onClick={()=>onSelect(show)}>
            <span className="sr-only">Edit </span>
            <Cover src={preferredCover(show.slug,show.cardImageUrl,show.artworkLocked) ?? show.cardImageUrl} title=""/>
            <span className="library-name">{show.title}</span>
            {(!show.isPublished || draftId===show.id) && <span className="library-badge">{draftId===show.id?"Draft":"Hidden"}</span>}
          </button>)}
        </div>
      </section>;
    })}
  </section>;
}
