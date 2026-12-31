import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { Anime } from "../../content/ContentProvider";
import { boardPositions, moveToSpot } from "../../lib/adminModel";
import { preferredCover } from "../../lib/covers";
import { framing } from "../../lib/framing";
import { hapticTick } from "../../lib/haptics";
import { SavedArtwork } from "../SavedArtwork";

export type ShelfMove = { id: string; revision: number; spot: number };

const steps: Record<string, [column: number, row: number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

/**
 * A shelf laid out as visitors see it. Drag a show to a new spot, tap two spots to swap them, or use the
 * arrow keys. Nothing is saved until the editor chooses Save order.
 */
export function ShelfBoard({ name, shows, onCancel, onSave }: {
  name: string; shows: Anime[]; onCancel: () => void; onSave: (moves: ShelfMove[]) => void;
}) {
  const [spots, setSpots] = useState(() => boardPositions(shows).slots.map(show => show?.id));
  const [picked, setPicked] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; from: number; over: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const board = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  // While dragging, the show underneath already slides to where it would land.
  const shown = drag ? moveToSpot(spots, drag.from, drag.over) : spots;
  const moves = shows.flatMap(show => {
    const spot = spots.indexOf(show.id);
    return spot >= 0 && spot !== show.sortOrder ? [{ id: show.id, revision: show.revision ?? 1, spot }] : [];
  });

  const move = (from: number, to: number) => {
    const id = spots[from];
    const title = shows.find(show => show.id === id)?.title;
    hapticTick();
    setPicked(null);
    setSpots(moveToSpot(spots, from, to));
    setAnnouncement(`${title}, spot ${to + 1}`);
  };
  const choose = (spot: number) => {
    const id = spots[spot];
    if (picked === null) { if (id) { hapticTick(); setPicked(id); } }
    else if (picked === id) setPicked(null);
    else move(spots.indexOf(picked), spot);
  };

  const spotAt = (event: PointerEvent) => {
    const rect = board.current!.getBoundingClientRect();
    const place = (value: number, size: number) => Math.min(2, Math.max(0, Math.floor(value / size * 3)));
    return place(event.clientX - rect.left, rect.width) + 3 * place(event.clientY - rect.top, rect.height);
  };
  const follow = (tile: HTMLElement, event: PointerEvent, id: string) => {
    const start = pointer.current;
    if (start?.id !== id) return;
    const x = event.clientX - start.x, y = event.clientY - start.y;
    if (!start.moved) {
      if (Math.hypot(x, y) < 6) return;
      start.moved = true;
      setPicked(null);
    }
    // Move the tile directly, so it keeps up with the finger.
    tile.style.setProperty("--x", x + "px");
    tile.style.setProperty("--y", y + "px");
    const from = spots.indexOf(id), over = spotAt(event);
    if (drag?.over !== over) setDrag({ id, from, over });
  };
  const release = (tile: HTMLElement, cancelled = false) => {
    const start = pointer.current;
    pointer.current = null;
    tile.style.removeProperty("--x");
    tile.style.removeProperty("--y");
    if (!start?.moved) return;
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; });
    if (drag && !cancelled && drag.over !== drag.from) move(drag.from, drag.over);
    setDrag(null);
  };

  return <div className="arrange">
    <p className="arrange-hint">Drag a show to a new spot, or tap two shows to swap them.</p>
    <div ref={board} className="arrange-board" role="group" aria-label={`Arrange ${name}`}>
      {spots.map((id, spot) => <button key={spot} type="button" className="arrange-spot" style={place(spot)}
        aria-label={`Spot ${spot + 1}, empty`} hidden={!!id} disabled={picked === null} onClick={() => choose(spot)}>{spot + 1}</button>)}
      {shows.map(show => {
        const dragging = drag?.id === show.id;
        const spot = dragging ? drag.from : shown.indexOf(show.id);
        if (spot < 0) return null;
        const cover = preferredCover(show.slug, show.cardImageUrl, show.artworkLocked);
        return <button key={show.id} type="button" className="arrange-tile" style={place(spot)} data-dragging={dragging || undefined}
          aria-pressed={picked === show.id} aria-label={`${show.title}, spot ${spots.indexOf(show.id) + 1}`}
          onPointerDown={event => {
            if (event.button || !event.isPrimary) return;
            pointer.current = { id: show.id, x: event.clientX, y: event.clientY, moved: false };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => follow(event.currentTarget, event, show.id)}
          onPointerUp={event => release(event.currentTarget)}
          onPointerCancel={event => release(event.currentTarget, true)}
          onClick={() => { if (!suppressClick.current) choose(spots.indexOf(show.id)); }}
          onKeyDown={event => {
            const step = steps[event.key];
            if (!step) { if (event.key === "Escape") setPicked(null); return; }
            event.preventDefault();
            const from = spots.indexOf(show.id);
            const column = from % 3 + step[0], row = Math.floor(from / 3) + step[1];
            if (column >= 0 && column < 3 && row >= 0 && row < 3) move(from, row * 3 + column);
          }}>
          <SavedArtwork className="arrange-cover" title="" sizes="250px" sources={[cover, show.cardImageUrl]} {...framing(show)} />
          <span className="arrange-name">{show.title}</span>
          {!show.isPublished && <span className="library-badge">Hidden</span>}
        </button>;
      })}
    </div>
    <p className="sr-only" role="status">{announcement}</p>
    <div className="arrange-actions">
      <button type="button" className="editor-text-button" onClick={onCancel}>Cancel</button>
      <button type="button" className="admin-button" disabled={!moves.length} onClick={() => onSave(moves)}>Save order</button>
    </div>
  </div>;
}

function place(spot: number) {
  return { "--column": spot % 3, "--row": Math.floor(spot / 3) } as CSSProperties;
}
