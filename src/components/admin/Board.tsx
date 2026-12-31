import { useRef, useState, type CSSProperties } from "react";
import { moveToSpot } from "../../lib/adminModel";
import { preferredCover } from "../../lib/covers";
import { framing } from "../../lib/framing";
import { hapticTick } from "../../lib/haptics";
import { spotIds, type Layout, type Show } from "../../lib/studioModel";
import { SavedArtwork } from "../SavedArtwork";
import { EditorIcon } from "./EditorIcon";
import { useTileDrag } from "./useTileDrag";

const steps: Record<string, [column: number, row: number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};
const place = (spot: number) => ({ "--column": spot % 3, "--row": Math.floor(spot / 3), "--n": spot }) as CSSProperties;

export function ShowArt({ show, sizes = "(max-width: 820px) 33vw, 380px" }: { show: Show; sizes?: string }) {
  const { slug, cardImageUrl, artworkLocked } = show.form;
  if (!cardImageUrl) return <span className="no-art"><EditorIcon name="picture" /></span>;
  return <SavedArtwork className="art" title="" sizes={sizes} sources={[preferredCover(slug, cardImageUrl, artworkLocked), cardImageUrl]} {...framing(show.form)} />;
}

/** A shelf laid out as visitors see it, with your drafts and new order already in place. */
export function Board({ name, layout, openId, ready, movable, live, onOpen, onAdd, onMove }: {
  name: string; layout: Layout; openId?: string;
  /** False until the database has answered. The board shows, but nothing can change yet. */
  ready: boolean;
  /** False for shows whose shelf is gone. They have no spots to trade. */
  movable: boolean;
  /** Plays a wave of light across the posters after publishing. */
  live: boolean;
  onOpen: (show: Show) => void; onAdd: (spot: number) => void; onMove: (from: number, to: number) => void;
}) {
  const board = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const move = (from: number, to: number) => {
    setAnnouncement(`${layout.slots[from]?.form.title}, spot ${to + 1}`);
    onMove(from, to);
  };
  const { drag, grab } = useTileDrag(board, move);

  const spots = spotIds(layout);
  // While dragging, the show underneath already slides to where it would land.
  const shown = drag ? moveToSpot(spots, drag.from, drag.over) : spots;
  const empty = shown.flatMap((id, spot) => id ? [] : [spot]);
  const badge = (show: Show) => !show.published ? "New" : show.draft && show.changes.length ? "Draft" : show.form.isPublished ? "" : "Hidden";
  const tile = (show: Show, spot: number) => {
    const { title } = show.form, mark = badge(show);
    const inPlace = spot >= 0;
    return <button key={show.published?.slug ?? show.id} type="button" className="tile" data-show-id={show.id} data-spot={inPlace ? spot : undefined}
      style={inPlace ? place(drag?.id === show.id ? drag.from : spot) : undefined} data-held={drag?.id === show.id || undefined}
      data-hidden={!show.form.isPublished || undefined} aria-current={openId === show.id || undefined}
      aria-label={`Edit ${title || "untitled show"}${mark && ", " + mark.toLowerCase()}`} aria-describedby={movable ? "board-help" : undefined}
      onPointerDown={event => { if (ready && movable && inPlace) grab(event, show.id, spot); }}
      onClick={() => onOpen(show)}
      onKeyDown={event => {
        const step = steps[event.key];
        if (!step || !inPlace || event.altKey || event.ctrlKey || event.metaKey) return;
        const column = spot % 3 + step[0], row = Math.floor(spot / 3) + step[1];
        if (column < 0 || column > 2 || row < 0 || row > 2) return;
        if (event.shiftKey) {
          event.preventDefault();
          if (ready && movable) { hapticTick(); move(spot, row * 3 + column); }
        } else if (!openId) {
          event.preventDefault();
          board.current?.querySelector<HTMLElement>(`[data-spot="${row * 3 + column}"]`)?.focus();
        }
      }}>
      <span className="tile-box"><ShowArt show={show} />
        {mark && <span className="tile-badge" data-mark={mark}>{mark}</span>}
        {movable && inPlace && <span className="tile-grip"><EditorIcon name="grip" /></span>}
      </span>
      <span className="tile-name">{title || "Untitled show"}</span>
    </button>;
  };

  return <>
    {movable && <p id="board-help" hidden>Drag to move it. With a keyboard, hold Shift and press an arrow key.</p>}
    <div ref={board} className="board" role="group" aria-label={name + " 3×3"} data-dragging={!!drag || undefined} data-live={live || undefined}>
      {layout.slots.map(show => show && tile(show, shown.indexOf(show.id)))}
      {movable && empty.map((spot, index) => <button key={"empty-" + index} type="button" className="tile tile-empty" style={place(spot)} data-spot={spot}
        disabled={!ready} aria-label={`Add a show to spot ${spot + 1}`} onClick={() => onAdd(spot)}>
        <span className="tile-box"><EditorIcon name="plus" /></span><span className="tile-name" aria-hidden="true">&nbsp;</span>
      </button>)}
    </div>
    {!!layout.overflow.length && <section className="board-extra" aria-label="Shows without a spot">
      <h2>Waiting for a spot</h2>
      <div>{layout.overflow.map(show => tile(show, -1))}</div>
    </section>}
    <p className="sr-only" role="status">{announcement}</p>
  </>;
}
