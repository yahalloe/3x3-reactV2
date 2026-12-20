import { useRef, useLayoutEffect, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import type { Anime } from "../content/ContentProvider";

export function useCarousel(
  root: RefObject<HTMLElement | null>,
  list: Anime[],
  index: number,
) {
  const navigate = useNavigate();
  const move = useRef<(i: number) => void>(() => {});
  const keys = JSON.stringify(list.map((item) => item.slug));
  useLayoutEffect(() => {
    if (!root.current || index < 0) return;
    const items: string[] = JSON.parse(keys);
    const rail = root.current.querySelector<HTMLElement>(".rail")!;
    const detail = root.current.querySelector<HTMLElement>(".show-layout")!;
    const carousel = root.current.querySelector<HTMLElement>(".carousel")!;
    const frames = Array.from(rail.querySelectorAll<HTMLElement>(".frame"));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const controller = new AbortController();
    const signal = controller.signal;
    let drag: { x: number; left: number } | null = null;
    let target: number | null = null;
    let settleTimer = 0;
    // Two extra posters at either end keep both neighbors in view across the seam.
    const edge = 2;
    function railPosition(i: number) {
      const item = frames[i + edge];
      return item.offsetLeft + (item.offsetWidth - rail.clientWidth) / 2;
    }
    function nearest() {
      const step = railPosition(1) - railPosition(0);
      return Math.max(
        -1,
        Math.min(
          items.length,
          Math.round((rail.scrollLeft - railPosition(0)) / step),
        ),
      );
    }
    let centeredWidth = 0;
    function centerPoster() {
      if (items.length < 2) return;
      centeredWidth = rail.clientWidth;
      target = null;
      rail.scrollTo({ left: railPosition(index), behavior: "instant" });
    }
    function paintRail() {
      const center = rail.scrollLeft + rail.clientWidth / 2;
      for (const item of frames) {
        const dx = item.offsetLeft + item.offsetWidth / 2 - center;
        const distance = Math.abs(dx) / item.offsetWidth;
        const d = distance < 0.01 ? 0 : Math.min(1, distance);
        item.style.setProperty("--distance", String(d));
        // Pan toward the center of each neighboring poster, away from empty margins.
        const crop = Math.max(
          0,
          Math.abs(dx) + item.offsetWidth / 2 - rail.clientWidth / 2,
        );
        const shift = Math.min(item.offsetWidth * 0.37, crop * 0.48);
        item.style.setProperty("--pan", -Math.sign(dx) * shift + "px");
        const inset = Math.min(item.offsetWidth, crop) + "px";
        item.style.setProperty("--left", dx < 0 ? inset : "0px");
        item.style.setProperty("--right", dx > 0 ? inset : "0px");
      }
    }
    function settle() {
      if (drag || items.length < 2) return;
      clearTimeout(settleTimer);
      // Rotation can fire scrollend for an old snap point before ResizeObserver runs.
      if (rail.clientWidth !== centeredWidth) {
        centerPoster();
        return;
      }
      const i = nearest();
      if (Math.abs(rail.scrollLeft - railPosition(i)) > 2) {
        // A long drag can reach the outer buffer beyond the last centered poster.
        if (
          rail.scrollLeft < railPosition(-1) ||
          rail.scrollLeft > railPosition(items.length)
        )
          moveTo(i);
        return;
      }
      target = null;
      const next = (i + items.length) % items.length;
      if (index !== next) navigate("/anime/" + items[next], { replace: true });
      paintRail();
    }
    function moveTo(i: number) {
      if (items.length < 2) return;
      target = Math.min(items.length, Math.max(-1, i));
      rail.scrollTo({
        left: railPosition(target),
        behavior: reduced.matches ? "instant" : "smooth",
      });
      if (reduced.matches) settle();
    }
    function step(delta: number) {
      moveTo((target ?? index) + delta);
    }
    move.current = moveTo;

    // Keep horizontal trackpad scrolling native. Group vertical wheel events so
    // one notch or a short burst of momentum doesn't skip through several shows.
    let wheelTotal = 0;
    let lastWheel = -Infinity;
    let wheelStep = -Infinity;
    carousel.addEventListener(
      "wheel",
      (event) => {
        if (
          items.length < 2 ||
          drag ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey ||
          Math.abs(event.deltaY) <= Math.abs(event.deltaX)
        )
          return;

        event.preventDefault();
        const now = performance.now();
        const delta =
          event.deltaY *
          (event.deltaMode === 1
            ? 40
            : event.deltaMode === 2
              ? rail.clientHeight
              : 1);
        if (now - lastWheel > 150 || wheelTotal * delta < 0) wheelTotal = 0;
        lastWheel = now;
        if (now - wheelStep < 260) return;
        wheelTotal += delta;
        if (Math.abs(wheelTotal) < 32) return;
        wheelStep = now;
        wheelTotal = 0;
        step(Math.sign(delta));
      },
      { signal, passive: false },
    );

    rail.addEventListener(
      "scroll",
      () => {
        paintRail();
        clearTimeout(settleTimer);
        settleTimer = window.setTimeout(settle, 120);
      },
      { signal, passive: true },
    );
    rail.addEventListener("scrollend", settle, { signal });
    const observer = new ResizeObserver(() => {
      if (rail.clientWidth === centeredWidth) return;
      centerPoster();
      paintRail();
    });
    observer.observe(rail);
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.altKey || event.metaKey || event.ctrlKey) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          step(event.key === "ArrowLeft" ? -1 : 1);
        }
      },
      { signal },
    );

    // The side buttons and reading area sit outside the native scroll container.
    // Only a deliberate horizontal gesture here changes shows.
    let swipeStart: Touch | null = null;
    detail.addEventListener(
      "touchstart",
      (event) => {
        swipeStart =
          event.target instanceof Element &&
          event.touches.length === 1 &&
          !rail.contains(event.target) &&
          !event.target.closest("a, .dots, #read-more")
            ? event.touches[0]
            : null;
      },
      { signal, passive: true },
    );
    detail.addEventListener(
      "touchcancel",
      () => {
        swipeStart = null;
      },
      { signal },
    );
    detail.addEventListener(
      "touchend",
      (event) => {
        if (!swipeStart || event.touches.length) return;
        const end = event.changedTouches[0];
        const dx = swipeStart.clientX - end.clientX;
        const dy = swipeStart.clientY - end.clientY;
        swipeStart = null;
        if (Math.abs(dx) >= 42 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
          if (event.cancelable) event.preventDefault();
          step(Math.sign(dx));
        }
      },
      { signal, passive: false },
    );

    // Mouse drag complements native touch and trackpad scrolling.
    rail.onpointerdown = (event) => {
      if (
        event.pointerType !== "mouse" ||
        event.button !== 0 ||
        items.length < 2
      )
        return;
      rail.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, left: rail.scrollLeft };
      rail.classList.add("dragging");
    };
    rail.onpointermove = (event) => {
      if (drag) rail.scrollLeft = drag.left + drag.x - event.clientX;
    };
    rail.addEventListener(
      "lostpointercapture",
      (event) => {
        if (!drag) return;
        const delta = drag.x - event.clientX;
        const destination =
          Math.abs(delta) > 32 ? index + Math.sign(delta) : index;
        drag = null;
        rail.classList.remove("dragging");
        moveTo(destination);
      },
      { signal },
    );
    centerPoster();
    paintRail();
    return () => {
      controller.abort();
      observer.disconnect();
      clearTimeout(settleTimer);
      rail.onpointerdown = rail.onpointermove = null;
      rail.classList.remove("dragging");
    };
  }, [index, keys, navigate, root]);
  return move;
}
