import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { flushSync } from "react-dom";
import { hapticTick } from "../../lib/haptics";

export type TileDrag = { id: string; from: number; over: number };
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Pick up a tile of a 3×3 at any time. A mouse starts after a few pixels. A finger holds for a moment first,
 * so that swiping still scrolls the page. Escape puts the tile back.
 */
export function useTileDrag(board: { current: HTMLElement | null }, onDrop: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<TileDrag | null>(null);
  const gesture = useRef<{ held: boolean; end: (keep: boolean) => void } | null>(null);
  const skipClick = useRef(false);
  const drop = useRef(onDrop);
  useEffect(() => { drop.current = onDrop; });

  useEffect(() => {
    const element = board.current;
    // Safari only lets a page stop scrolling when the listener was there before the finger came down.
    const hold = (event: TouchEvent) => { if (gesture.current?.held && event.cancelable) event.preventDefault(); };
    const menu = (event: Event) => { if (gesture.current) event.preventDefault(); };
    const click = (event: Event) => {
      if (!skipClick.current) return;
      skipClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    };
    element?.addEventListener("touchmove", hold, { passive: false });
    element?.addEventListener("contextmenu", menu);
    element?.addEventListener("click", click, true);
    return () => {
      element?.removeEventListener("touchmove", hold);
      element?.removeEventListener("contextmenu", menu);
      element?.removeEventListener("click", click, true);
      gesture.current?.end(false);
    };
  }, [board]);

  const grab = (event: ReactPointerEvent<HTMLElement>, id: string, from: number) => {
    if (event.button || !event.isPrimary || gesture.current || !board.current) return;
    const tile = event.currentTarget, { pointerId } = event, touch = event.pointerType === "touch";
    const style = getComputedStyle(board.current);
    const width = tile.offsetWidth + parseFloat(style.columnGap), height = tile.offsetHeight + parseFloat(style.rowGap);
    const start = { x: event.clientX, y: event.clientY, scroll: window.scrollY };
    let { x, y } = start, last = x, tilt = 0, over = from, frame = 0;

    const draw = () => {
      const edge = 72;
      const pull = y < edge ? y - edge : y > innerHeight - edge ? y - innerHeight + edge : 0;
      if (pull) window.scrollBy({ top: pull / 6, behavior: "instant" });
      const dx = x - start.x, dy = y - start.y + window.scrollY - start.scroll;
      tilt += (clamp((x - last) * .9, -7, 7) - tilt) * .22;
      last = x;
      tile.style.setProperty("--x", dx + "px");
      tile.style.setProperty("--y", dy + "px");
      tile.style.setProperty("--tilt", tilt.toFixed(2) + "deg");
      const next = clamp(Math.round(from % 3 + dx / width), 0, 2) + 3 * clamp(Math.round(Math.floor(from / 3) + dy / height), 0, 2);
      if (next !== over) { over = next; setDrag({ id, from, over }); }
      frame = requestAnimationFrame(draw);
    };
    const begin = () => {
      current.held = true;
      hapticTick();
      setDrag({ id, from, over });
      draw();
    };
    const move = (moved: PointerEvent) => {
      if (moved.pointerId !== pointerId) return;
      ({ clientX: x, clientY: y } = moved);
      if (current.held || Math.hypot(x - start.x, y - start.y) < 7) return;
      if (touch) end(false); else begin();
    };
    const end = (keep: boolean) => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
      gesture.current = null;
      if (!current.held) return;
      // The browser reports a click after a drag. It must not open the show.
      skipClick.current = true;
      setTimeout(() => { skipClick.current = false; }, 60);
      hapticTick();
      flushSync(() => {
        setDrag(null);
        if (keep && over !== from) drop.current(from, over);
      });
      for (const name of ["--x", "--y", "--tilt"]) tile.style.removeProperty(name);
    };
    const up = (done: PointerEvent) => { if (done.pointerId === pointerId) end(true); };
    const cancel = (done: PointerEvent) => { if (done.pointerId === pointerId) end(false); };
    const key = (pressed: KeyboardEvent) => {
      if (pressed.key !== "Escape" || !current.held) return;
      pressed.stopPropagation();
      end(false);
    };
    const current = { held: false, end };
    gesture.current = current;
    const timer = touch ? setTimeout(begin, 230) : undefined;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
  };
  return { drag, grab };
}
