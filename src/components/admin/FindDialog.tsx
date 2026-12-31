import { useEffect, useRef, useState } from "react";
import type { JikanSearchResult } from "../../lib/jikan";
import type { Show } from "../../lib/studioModel";
import { JikanAnimePicker } from "../JikanAnimePicker";
import { ShowArt } from "./Board";
import { EditorIcon } from "./EditorIcon";

function useDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return { ref: dialog, onClick: (event: React.MouseEvent) => { if (event.target === dialog.current) dialog.current?.close(); } };
}

/** Jump to any of your shows by typing part of its name. */
export function FindDialog({ shows, shelfName, onPick, onAdd, onClose }: {
  shows: Show[]; shelfName: (show: Show) => string; onPick: (show: Show) => void; onAdd?: () => void; onClose: () => void;
}) {
  const dialog = useDialog();
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const text = query.trim().toLowerCase();
  const found = shows.filter(({ form }) => form.title.toLowerCase().includes(text) || form.slug.includes(text));
  const move = (by: number) => {
    const next = (at + by + found.length) % found.length;
    setAt(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };
  return <dialog {...dialog} className="find" aria-label="Find a show" onClose={onClose}>
    <label className="find-box"><EditorIcon name="find" />
      <input type="search" autoFocus autoComplete="off" aria-label="Find a show" placeholder="Find a show" value={query}
        onChange={event => { setQuery(event.target.value); setAt(0); }}
        onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); if (found.length) move(event.key === "ArrowDown" ? 1 : -1); }
          if (event.key === "Enter" && found[at]) { event.preventDefault(); onPick(found[at]); }
        }} />
      <button type="button" className="round" aria-label="Close" onClick={() => dialog.ref.current?.close()}><EditorIcon name="close" /></button>
    </label>
    <ul ref={list}>{found.map((show, index) => <li key={show.id}>
      <button type="button" tabIndex={-1} data-on={index === at || undefined} onClick={() => onPick(show)}>
        <span className="thumb"><ShowArt show={show} sizes="40px" /></span>{show.form.title || "Untitled show"}<small>{shelfName(show)}</small></button>
    </li>)}</ul>
    {!found.length && <p className="find-foot" role="status">None of your shows match. {onAdd && <button type="button" className="editor-text-button" onClick={onAdd}>Add a show</button>}</p>}
  </dialog>;
}

/** Search the anime catalog. Choosing a result puts it on the board as a private draft. */
export function AddDialog({ place, onPick, onByHand, onClose }: {
  place: string; onPick: (entry: JikanSearchResult) => void; onByHand: () => void; onClose: () => void;
}) {
  const dialog = useDialog();
  return <dialog {...dialog} className="find add" aria-labelledby="add-title" onClose={onClose}>
    <header><div><h2 id="add-title">Add a show</h2><p>{place}</p></div>
      <button type="button" className="round" aria-label="Close" onClick={() => dialog.ref.current?.close()}><EditorIcon name="close" /></button></header>
    <JikanAnimePicker onSelect={onPick} />
    <p className="find-foot">Not in the catalog? <button type="button" className="editor-text-button" onClick={onByHand}>Fill it in by hand</button></p>
  </dialog>;
}
