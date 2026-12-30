import { useState, useRef, useLayoutEffect, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import type { Anime } from "../content/ContentProvider";

export function useCarousel(
  root: RefObject<HTMLElement | null>,
  list: Anime[],
  index: number,
) {
  const [visibleIndex, setVisibleIndex] = useState(index);
  const navigate = useNavigate();
  const move = useRef<(i: number) => void>(() => {});
  const advance = useRef<(delta: number) => void>(() => {});
  const keys = JSON.stringify(list.map((item) => item.slug));
  useLayoutEffect(() => {
    setVisibleIndex(index);
    let displayed = index;
    let committed = index;
    if (!root.current || index < 0) return;
    const items: string[] = JSON.parse(keys);
    const rail = root.current.querySelector<HTMLElement>(".rail")!;
    const detail = root.current.querySelector<HTMLElement>(".show-layout")!;
    const carousel = root.current.querySelector<HTMLElement>(".carousel")!;
    const frames = Array.from(rail.querySelectorAll<HTMLElement>(".frame"));
    const dots = Array.from(carousel.querySelectorAll<HTMLElement>(".dots button"));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = matchMedia("(pointer: coarse)");
    const controller = new AbortController();
    const signal = controller.signal;
    let drag: { x: number; left: number } | null = null;
    let touch: { x: number; y: number; start: number; left: number; locked: boolean } | null = null;
    let target: number | null = null;
    let settleTimer = 0;
    let raf = 0;
    let velocity = 0;
    let gliding = false;
    let geometry: { center: number; width: number }[] = [];
    // Two extra posters at either end keep both neighbors in view across the seam.
    const edge = 2;
    function railPosition(i: number) {
      return geometry[i + edge].center - centeredWidth / 2;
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
      touch = null;
      rail.classList.remove("dragging");
      stopGlide();
      centeredWidth = rail.clientWidth;
      geometry = frames.map((frame) => {
        const width = frame.offsetWidth;
        return { center: frame.offsetLeft + width / 2, width };
      });
      if (items.length < 2) return;
      target = null;
      rail.scrollTo({ left: railPosition(index), behavior: "instant" });
    }
    // Slide the highlighted dot with the poster, including across the loop seam.
    function paintDots() {
      if (items.length < 2) return;
      // Measure the whole loop so rounded poster offsets don't add up across dots.
      const step = (railPosition(items.length) - railPosition(0)) / items.length;
      const raw = (rail.scrollLeft - railPosition(0)) / step;
      const position = Math.abs(raw - Math.round(raw)) < 0.01 ? Math.round(raw) : raw;
      dots.forEach((dot, n) => {
        const offset = Math.abs(position - n) % items.length;
        const distance = Math.min(offset, items.length - offset);
        const active = Math.max(0, 1 - distance);
        dot.style.setProperty("--active", active.toFixed(3));
      });
    }
    function paintRail() {
      paintDots();
      // Skip passing titles on long dot jumps. Commit the URL only at rest.
      // The article switches with the dots, as the next poster passes halfway.
      if (items.length > 1) {
        const closest = nearest();
        const next = (closest + items.length) % items.length;
        if (next !== displayed && (target === null || closest === target)) {
          displayed = next;
          setVisibleIndex(next);
        }
      }
      const center = rail.scrollLeft + centeredWidth / 2;
      frames.forEach((item, n) => {
        const { center: midpoint, width } = geometry[n];
        const dx = midpoint - center;
        const distance = Math.abs(dx) / width;
        const d = distance < 0.01 ? 0 : Math.min(1, distance);
        item.style.setProperty("--distance", String(d));
        // Pan toward the center of each neighboring poster, away from empty margins.
        const crop = Math.max(0, Math.abs(dx) + width / 2 - centeredWidth / 2);
        const shift = Math.min(width * 0.37, crop * 0.48);
        item.style.setProperty("--pan", -Math.sign(dx) * shift + "px");
        const inset = Math.min(width, crop) + "px";
        item.style.setProperty("--left", dx < 0 ? inset : "0px");
        item.style.setProperty("--right", dx > 0 ? inset : "0px");
      });
    }
    function settle() {
      if (drag || touch || gliding || items.length < 2) return;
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
      if (i !== next) rail.scrollLeft = railPosition(next);
      if (committed !== next) {
        committed = next;
        navigate("/anime/" + items[next], {
          replace: true,
          state: { carousel: true },
        });
      }
      paintRail();
    }
    function stopGlide() {
      if (!gliding) return;
      cancelAnimationFrame(raf);
      gliding = false;
      velocity = 0;
      target = null;
      rail.classList.remove("gliding");
    }
    function moveTo(i: number, initialVelocity = velocity) {
      if (items.length < 2 || drag || touch?.locked) return;
      target = Math.min(items.length, Math.max(-1, i));
      const to = railPosition(target);
      if (reduced.matches || Math.abs(rail.scrollLeft - to) < 1) {
        stopGlide();
        rail.scrollTo({ left: to, behavior: "instant" });
        settle();
        return;
      }

      cancelAnimationFrame(raf);
      gliding = true;
      rail.classList.add("gliding");
      velocity = initialVelocity;
      const stiffness = 190;
      const damping = 2 * Math.sqrt(stiffness) * 0.96;
      // Keep subpixel motion even when the browser rounds scrollLeft.
      const start = rail.scrollLeft;
      const startedAt = performance.now();
      let x = start;
      let last = startedAt;
      function tick(now: number) {
        const elapsed = Math.max(0, now - startedAt);
        if (coarse.matches) {
          // A bounded ease-out avoids spring overshoot and long settling tails
          // between quick flicks, including on low-frame-rate devices.
          const progress = Math.min(1, elapsed / 230);
          x = to + (start - to) * (1 - progress) ** 3;
        } else {
          const dt = Math.max(0, Math.min(0.032, (now - last) / 1000));
          last = now;
          velocity += (stiffness * (to - x) - damping * velocity) * dt;
          x += velocity * dt;
        }
        if (Math.abs(to - x) < 0.5 && (coarse.matches || Math.abs(velocity) < 10)) {
          rail.scrollLeft = to;
          // Let the final position render before restoring native scroll snapping.
          raf = requestAnimationFrame(() => {
            stopGlide();
            // A finger may already be down for the next swipe.
            if (touch) target = nearest();
            settle();
          });
          return;
        }
        rail.scrollLeft = x;
        raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
    }
    function step(delta: number) {
      const from = target ?? committed;
      if (from < 0 || from >= items.length) {
        // Continue through the duplicate frames without animating back across the shelf.
        const actual = (from + items.length) % items.length;
        rail.scrollLeft += railPosition(actual) - railPosition(from);
        moveTo(actual + delta, 0);
      } else {
        moveTo(from + delta);
      }
    }
    move.current = moveTo;
    advance.current = step;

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
        step(-Math.sign(delta));
      },
      { signal, passive: false },
    );

    rail.addEventListener(
      "scroll",
      () => {
        paintRail();
        if (gliding || drag || touch?.locked) return;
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

    // Let the browser own vertical movement and zoom. Horizontal gestures on
    // both the poster and the article share one destination and animation.
    function finishTouch(dx: number) {
      const ended = touch;
      touch = null;
      if (!ended) return;
      if (!ended.locked) {
        if (!gliding && target !== null) settle();
        return;
      }
      const direction = Math.abs(dx) >= 36 ? Math.sign(dx) : 0;
      moveTo(ended.start + direction, 0);
      rail.classList.remove("dragging");
    }
    let gesture = new AbortController();
    detail.addEventListener("touchstart", event => {
      if (event.touches.length !== 1) {
        finishTouch(0);
        return;
      }
      if (items.length < 2 || drag || !(event.target instanceof Element) ||
          event.target.closest("a, .dots, #read-more, summary, button:not(.previous,.next)")) return;
      const finger = event.touches[0];
      touch = { x: finger.clientX, y: finger.clientY, start: index, left: 0, locked: false };
      // Changing shows replaces the article, and touch events on a removed
      // element no longer bubble here. Listen on the touched element itself.
      gesture.abort();
      gesture = new AbortController();
      const options = { signal: gesture.signal, passive: true };
      event.target.addEventListener("touchmove", onTouchMove as EventListener, options);
      event.target.addEventListener("touchcancel", () => finishTouch(0), options);
      event.target.addEventListener("touchend", onTouchEnd as EventListener, { ...options, passive: false });
    }, { signal, passive: true });

    function onTouchMove(event: TouchEvent) {
      if (!touch || event.touches.length !== 1) return;
      const dx = touch.x - event.touches[0].clientX;
      const dy = touch.y - event.touches[0].clientY;
      if (!touch.locked) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
        if (Math.abs(dx) < 1.5 * Math.abs(dy)) {
          finishTouch(0);
          return;
        }
        // A second flick starts from the pending show, even before the URL
        // changes. Keep the fractional offset when crossing the loop seam.
        const closest = nearest();
        const from = target !== null && Math.abs(target - closest) <= 1 ? target : closest;
        touch.start = (from + items.length) % items.length;
        touch.locked = true;
        clearTimeout(settleTimer);
        rail.classList.add("dragging");
        stopGlide();
        target = null;
        touch.left = rail.scrollLeft + railPosition(touch.start) - railPosition(from);
      }
      const min = railPosition(touch.start - 1);
      const max = railPosition(touch.start + 1);
      rail.scrollLeft = Math.max(min, Math.min(max, touch.left + dx));
    }

    function onTouchEnd(event: TouchEvent) {
      if (!touch) return;
      // Browsers can suppress the second synthetic click of a double tap.
      const arrow = event.target instanceof Element && event.target.closest(".previous,.next");
      if (arrow && !touch.locked && event.cancelable) {
        event.preventDefault();
        touch = null;
        step(arrow.matches(".next") ? 1 : -1);
        return;
      }
      // A swipe beginning on an arrow must not also produce a button click.
      if (touch.locked && event.cancelable) event.preventDefault();
      finishTouch(touch.x - event.changedTouches[0].clientX);
    }

    // Mouse and trackpad scrolling stay independent of touch gestures.
    rail.addEventListener(
      "wheel",
      (event) => {
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) stopGlide();
      },
      { signal, passive: true },
    );

    const samples: { t: number; x: number }[] = [];
    function sample(event: PointerEvent) {
      const t = event.timeStamp;
      samples.push({ t, x: event.clientX });
      while (samples.length > 1 && t - samples[0].t > 100) samples.shift();
    }
    rail.onpointerdown = (event) => {
      if (
        event.pointerType !== "mouse" ||
        event.button !== 0 ||
        items.length < 2
      )
        return;
      stopGlide();
      rail.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, left: rail.scrollLeft };
      samples.length = 0;
      sample(event);
      rail.classList.add("dragging");
    };
    rail.onpointermove = (event) => {
      if (!drag) return;
      sample(event);
      rail.scrollLeft = drag.left + drag.x - event.clientX;
    };
    rail.addEventListener(
      "lostpointercapture",
      (event) => {
        if (!drag) return;
        sample(event);
        const first = samples[0];
        const elapsed = event.timeStamp - first.t;
        const speed = elapsed > 0 ? (first.x - event.clientX) / elapsed : 0;
        const delta = drag.x - event.clientX;
        const direction =
          Math.abs(speed) > 0.4
            ? Math.sign(speed)
            : Math.abs(delta) > 32
              ? Math.sign(delta)
              : 0;
        drag = null;
        moveTo(
          index + direction,
          Math.max(-3000, Math.min(3000, speed * 1000)),
        );
        rail.classList.remove("dragging");
      },
      { signal },
    );
    centerPoster();
    paintRail();
    return () => {
      controller.abort();
      gesture.abort();
      stopGlide();
      observer.disconnect();
      clearTimeout(settleTimer);
      rail.onpointerdown = rail.onpointermove = null;
      rail.classList.remove("dragging");
    };
  }, [index, keys, navigate, root]);
  return { move, advance, visibleIndex };
}
