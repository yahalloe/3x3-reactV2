import { useState, useRef, useLayoutEffect, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import type { Anime } from "../content/ContentProvider";
import { posterMoved } from "./posterTransition";

const mod = (value: number, size: number) => ((value % size) + size) % size;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const STIFFNESS = 14;

// Shuffle runs through at least this many posters, over this many seconds.
const SPIN_POSTERS = 12;
const SPIN_SECONDS = 2.6;

// How far a spin has come: a quick start, then a long slowdown onto the show.
function spun(time: number) {
  const start = 0.12;
  const total = start / 2 + (1 - start) / 3;
  if (time >= 1) return 1;
  if (time < start) return (time * time) / (2 * start) / total;
  const left = (1 - time) / (1 - start);
  return 1 - ((1 - start) / 3) * left ** 3 / total;
}

// Both neighbors and the posters beyond them need their own element, so short
// collections repeat.
export const posterCopies = (count: number) => count < 2 ? 1 : Math.ceil(5 / count);

/*
 * The carousel owns its position instead of scrolling an element. Scroll offsets
 * are rounded to whole pixels, and the browser moves them separately from the
 * crop, shade and dots, which shows up as jitter. Here everything is painted from
 * one fractional position, once per frame.
 *
 * The position is measured in posters and may run past either end. It is wrapped
 * only when painting, so looping never needs a jump.
 */
export function useCarousel(
  root: RefObject<HTMLElement | null>,
  list: Anime[],
  index: number,
  spinTo?: string,
) {
  const [visibleIndex, setVisibleIndex] = useState(index);
  // The router returns a new function after every navigation. Restarting the
  // carousel for it would drop a gesture that is still under way.
  const navigate = useNavigate();
  const go = useRef(navigate);
  const move = useRef<(i: number) => void>(() => {});
  const advance = useRef<(delta: number) => void>(() => {});
  const sync = useRef<(i: number) => void>(() => {});
  const latest = useRef(index);
  const spin = useRef(spinTo);
  const keys = JSON.stringify(list.map((item) => item.slug));

  useLayoutEffect(() => {
    go.current = navigate;
    spin.current = spinTo;
  }, [navigate, spinTo]);

  // The article has changed to the show that a spin is landing on.
  useLayoutEffect(() => {
    root.current?.classList.remove("spinning");
  }, [visibleIndex, root]);

  useLayoutEffect(() => {
    latest.current = index;
    sync.current(index);
  }, [index]);

  useLayoutEffect(() => {
    const first = latest.current;
    setVisibleIndex(first);
    const show = root.current;
    if (!show || first < 0) return;
    const items: string[] = JSON.parse(keys);
    const count = items.length;
    if (count < 2) return;
    const rail = show.querySelector<HTMLElement>(".rail")!;
    const detail = show.querySelector<HTMLElement>(".show-layout")!;
    const carousel = show.querySelector<HTMLElement>(".carousel")!;
    const frames = Array.from(rail.querySelectorAll<HTMLElement>(".frame"));
    const shades = frames.map((frame) => frame.querySelector<HTMLElement>(".shade")!);
    const dots = Array.from(carousel.querySelectorAll<HTMLElement>(".dots button"));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = matchMedia("(pointer: coarse)");
    const controller = new AbortController();
    const signal = controller.signal;

    let position = first;
    let displayed = first;
    let committed = first;
    // Shows this carousel navigated to, until their route renders.
    const navigated: number[] = [];
    let target: number | null = null;
    let glide: { from: number; to: number; velocity: number; startedAt: number; spin?: boolean } | null = null;
    let raf = 0;
    let windowWidth = 0;
    let width = 0;
    let step = 1;
    let drag: { x: number; from: number } | null = null;
    let touch: { x: number; y: number; start: number; from: number; locked: boolean } | null = null;

    function measure() {
      // Only the selected poster is laid out before the first paint.
      const frame = frames[mod(Math.round(position), count)];
      frame.style.display = "block";
      windowWidth = rail.clientWidth;
      width = parseFloat(getComputedStyle(frame).width);
      step = width + parseFloat(getComputedStyle(rail).columnGap);
    }

    function paint() {
      const closest = Math.round(position);
      const next = mod(closest, count);
      // The article switches with the dots, as the next poster passes halfway.
      // Skip passing titles on long dot jumps. Commit the URL only at rest.
      if (next !== displayed && (target === null || closest === target)) {
        displayed = next;
        setVisibleIndex(next);
      }
      frames.forEach((frame, n) => {
        const half = frames.length / 2;
        const offset = mod(n - position + half, frames.length) - half;
        const distance = Math.abs(offset);
        // Lay out nearby posters early so their artwork is ready to slide in.
        if (distance <= 2.5) frame.style.display = "block";
        const shown = distance < 2;
        frame.style.visibility = shown ? "visible" : "hidden";
        if (!shown) return;
        const dx = offset * step;
        const shade = Math.min(1, Math.abs(dx) / width);
        frame.style.transform = `translate3d(${dx}px,0,0) scaleY(${1 - shade * 0.11})`;
        shades[n].style.opacity = String(shade * 0.52);
        // Pan toward the center of each neighboring poster, away from empty margins.
        const crop = Math.max(0, Math.abs(dx) + width / 2 - windowWidth / 2);
        const pan = -Math.sign(dx) * Math.min(width * 0.37, crop * 0.48);
        (frame.firstElementChild as HTMLElement).style.transform = `translate3d(${pan}px,0,0)`;
        const inset = Math.min(width, crop) + "px";
        frame.style.clipPath = `inset(0 ${dx > 0 ? inset : "0px"} 0 ${dx < 0 ? inset : "0px"} round var(--corner))`;
      });
      // Slide the highlighted dot with the poster, including across the loop seam.
      dots.forEach((dot, n) => {
        const offset = mod(n - position, count);
        const active = Math.max(0, 1 - Math.min(offset, count - offset)).toFixed(3);
        if (dot.style.getPropertyValue("--active") !== active) dot.style.setProperty("--active", active);
      });
    }

    // Input can arrive several times per frame. Paint it once.
    function schedule() {
      if (!raf) raf = requestAnimationFrame(tick);
    }

    function tick(now: number) {
      raf = 0;
      if (!glide) {
        paint();
        return;
      }
      const elapsed = Math.max(0, now - glide.startedAt) / 1000;
      const distance = glide.from - glide.to;
      let speed = 0;
      if (glide.spin) {
        const time = elapsed / SPIN_SECONDS;
        position = glide.from - distance * spun(time);
        // Finish by the clock. The last part is slower than a spring's.
        speed = time < 1 ? Infinity : 0;
      } else if (coarse.matches) {
        // A bounded ease-out avoids long settling tails between quick flicks.
        position = glide.to + distance * (1 - Math.min(1, elapsed / 0.23)) ** 3;
      } else {
        // A critically damped spring, solved for the elapsed time so that a late
        // frame lands where it should instead of slowing the movement down.
        const pull = glide.velocity + STIFFNESS * distance;
        const decay = Math.exp(-STIFFNESS * elapsed);
        position = glide.to + (distance + pull * elapsed) * decay;
        speed = (glide.velocity - STIFFNESS * pull * elapsed) * decay;
      }
      currentVelocity = glide.spin ? 0 : speed;
      if (Math.abs(position - glide.to) * step < 0.3 && Math.abs(speed) * step < 10) {
        position = glide.to;
        stopGlide();
        settle();
        return;
      }
      paint();
      schedule();
    }

    // Shuffle opens one show and spins on to another.
    let spinning = false;
    function startSpin(to: number) {
      const distance = mod(to - position, count);
      const laps = Math.ceil((SPIN_POSTERS - distance) / count);
      target = position + distance + Math.max(0, laps) * count;
      glide = { from: position, to: target, velocity: 0, startedAt: performance.now(), spin: true };
      rail.classList.add("gliding");
      schedule();
    }
    async function prepareSpin(to: number) {
      spinning = true;
      show!.classList.add("spinning");
      // Lay out every poster so that their artwork loads before they pass by.
      frames.forEach((frame) => { frame.style.display = "block"; });
      const artwork = Promise.allSettled(Array.from(rail.querySelectorAll("img"), (image) => image.decode()));
      await posterMoved();
      await Promise.race([artwork, new Promise((resolve) => setTimeout(resolve, 500))]);
      if (spinning && !signal.aborted) startSpin(to);
    }
    // Any other movement takes over from a spin.
    function endSpin() {
      if (!spinning) return;
      spinning = false;
      show!.classList.remove("spinning");
      if (glide?.spin) target = null;
    }

    let currentVelocity = 0;
    function stopGlide() {
      endSpin();
      glide = null;
      currentVelocity = 0;
      target = null;
      rail.classList.remove("gliding");
    }

    function settle() {
      const next = mod(Math.round(position), count);
      position = next;
      paint();
      // Landing also clears the request to spin, so a reload doesn't repeat it.
      if (committed === next && !spin.current) return;
      if (committed !== next) navigated.push(next);
      committed = next;
      go.current("/anime/" + items[next], {
        replace: true,
        state: { carousel: true },
      });
    }

    function moveTo(to: number, velocity = currentVelocity) {
      if (drag || touch?.locked) return;
      endSpin();
      if (reduced.matches || Math.abs(position - to) * step < 0.3) {
        stopGlide();
        position = to;
        settle();
        return;
      }
      target = to;
      // Any faster toward the target and the poster would overshoot it.
      const limit = STIFFNESS * (to - position);
      velocity = limit > 0 ? Math.min(limit, velocity) : Math.max(limit, velocity);
      glide = { from: position, to, velocity, startedAt: performance.now() };
      rail.classList.add("gliding");
      schedule();
    }

    // Continue from the show already on its way, unless it is still far off.
    function origin() {
      const closest = Math.round(position);
      return target !== null && Math.abs(target - closest) <= 1 ? target : closest;
    }

    function advanceBy(delta: number) {
      swipe = null;
      endSpin();
      moveTo((target ?? Math.round(position)) + delta);
    }
    advance.current = advanceBy;
    move.current = (i) => {
      swipe = null;
      moveTo(i + count * Math.floor(Math.round(position) / count));
    };
    sync.current = (i) => {
      // Our own navigation has caught up; the poster may already be moving again.
      const own = navigated.indexOf(i);
      if (own >= 0) {
        navigated.splice(0, own + 1);
        return;
      }
      if (i < 0 || i === committed) return;
      stopGlide();
      position = committed = i;
      paint();
    };

    // Group vertical wheel events so one notch or a short burst of momentum
    // doesn't skip through several shows.
    let wheelTotal = 0;
    let lastWheel = -Infinity;
    let wheelStep = -Infinity;
    function wheelNotch(delta: number, now: number) {
      if (now - lastWheel > 150 || wheelTotal * delta < 0) wheelTotal = 0;
      lastWheel = now;
      if (now - wheelStep < 260) return;
      wheelTotal += delta;
      if (Math.abs(wheelTotal) < 32) return;
      wheelStep = now;
      wheelTotal = 0;
      advanceBy(Math.sign(delta));
    }

    // A sideways trackpad swipe moves the poster directly, by one show at most.
    // Once the fingers lift, the momentum events that follow are ignored.
    let swipe: {
      start: number; from: number; moved: number;
      speed: number; peak: number; released: boolean; quietest: number;
    } | null = null;
    let lastSwipe = -Infinity;
    let swipeTimer = 0;
    function releaseSwipe(velocity: number) {
      clearTimeout(swipeTimer);
      if (!swipe || swipe.released) return;
      swipe.released = true;
      swipe.quietest = swipe.speed;
      const moved = position - swipe.start;
      moveTo(swipe.start + (Math.abs(moved) > 0.12 ? Math.sign(moved) : 0), velocity);
    }
    function wheelSwipe(delta: number, now: number) {
      const size = Math.abs(delta);
      if (now - lastSwipe > 150) swipe = null;
      lastSwipe = now;
      if (swipe?.released) {
        const turned = swipe.moved * delta < 0 && size > 6;
        if (!turned && size < swipe.quietest * 2 + 8) {
          swipe.quietest = Math.min(swipe.quietest, size);
          return;
        }
        swipe = null;
      }
      if (!swipe) {
        const start = origin();
        stopGlide();
        swipe = { start, from: position, moved: 0, speed: size, peak: 0, released: false, quietest: 0 };
      }
      swipe.moved += delta;
      swipe.speed = swipe.speed * 0.6 + size * 0.4;
      swipe.peak = Math.max(swipe.peak, swipe.speed);
      position = clamp(swipe.from + swipe.moved / step, swipe.start - 1, swipe.start + 1);
      const moved = Math.abs(position - swipe.start);
      clearTimeout(swipeTimer);
      if (moved >= 1 || (moved > 0.12 && swipe.speed < swipe.peak * 0.6)) {
        releaseSwipe(Math.sign(delta) * Math.min(3000, swipe.speed * 60) / step);
      } else {
        swipeTimer = window.setTimeout(() => releaseSwipe(0), 110);
        schedule();
      }
    }

    carousel.addEventListener(
      "wheel",
      (event) => {
        if (drag || touch?.locked || event.ctrlKey || event.metaKey || event.altKey) return;
        const unit = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? rail.clientHeight : 1;
        const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
        event.preventDefault();
        const now = event.timeStamp;
        // Shift turns a mouse wheel sideways. It still moves in notches.
        if (event.shiftKey) wheelNotch((sideways ? event.deltaX : event.deltaY) * unit, now);
        else if (sideways) wheelSwipe(event.deltaX * unit, now);
        else if (event.deltaY) wheelNotch(-event.deltaY * unit, now);
      },
      { signal, passive: false },
    );

    document.addEventListener(
      "keydown",
      (event) => {
        if (event.altKey || event.metaKey || event.ctrlKey) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          advanceBy(event.key === "ArrowLeft" ? -1 : 1);
        }
      },
      { signal },
    );

    // Let the browser own vertical movement and zoom. Horizontal gestures on
    // both the poster and the article share one destination and animation.
    function finishTouch(dx: number) {
      const ended = touch;
      touch = null;
      if (!ended?.locked) return;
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
      if (drag || !(event.target instanceof Element) ||
          event.target.closest("a, .dots, #read-more, summary, button:not(.previous,.next)")) return;
      const finger = event.touches[0];
      touch = { x: finger.clientX, y: finger.clientY, start: 0, from: 0, locked: false };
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
        // A second flick starts from the pending show, even before the URL changes.
        touch.start = origin();
        touch.from = position;
        touch.locked = true;
        rail.classList.add("dragging");
        stopGlide();
      }
      position = clamp(touch.from + dx / step, touch.start - 1, touch.start + 1);
      schedule();
    }

    function onTouchEnd(event: TouchEvent) {
      if (!touch) return;
      // Browsers can suppress the second synthetic click of a double tap.
      const arrow = event.target instanceof Element && event.target.closest(".previous,.next");
      if (arrow && !touch.locked && event.cancelable) {
        event.preventDefault();
        touch = null;
        advanceBy(arrow.matches(".next") ? 1 : -1);
        return;
      }
      // A swipe beginning on an arrow must not also produce a button click.
      if (touch.locked && event.cancelable) event.preventDefault();
      finishTouch(touch.x - event.changedTouches[0].clientX);
    }

    const samples: { t: number; x: number }[] = [];
    function sample(event: PointerEvent) {
      const t = event.timeStamp;
      samples.push({ t, x: event.clientX });
      while (samples.length > 1 && t - samples[0].t > 100) samples.shift();
    }
    rail.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      releaseSwipe(0);
      stopGlide();
      rail.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, from: position };
      samples.length = 0;
      sample(event);
      rail.classList.add("dragging");
    }, { signal });
    rail.addEventListener("pointermove", (event) => {
      if (!drag) return;
      sample(event);
      position = drag.from + (drag.x - event.clientX) / step;
      schedule();
    }, { signal });
    rail.addEventListener("lostpointercapture", (event) => {
      if (!drag) return;
      sample(event);
      const first = samples[0];
      const elapsed = event.timeStamp - first.t;
      const speed = elapsed > 0 ? (first.x - event.clientX) / elapsed : 0;
      const delta = drag.x - event.clientX;
      const closest = Math.round(position);
      // A flick carries on to the next poster in its direction. A slow drag
      // moves on after a short distance, or stays wherever it was taken.
      const to = Math.abs(speed) > 0.4
        ? (speed > 0 ? Math.ceil(position) : Math.floor(position))
        : closest === Math.round(drag.from) && Math.abs(delta) > 32
          ? closest + Math.sign(delta)
          : closest;
      drag = null;
      rail.classList.remove("dragging");
      moveTo(to, clamp(speed * 1000, -3000, 3000) / step);
    }, { signal });

    const observer = new ResizeObserver(() => {
      if (rail.clientWidth === windowWidth) return;
      measure();
      paint();
    });
    observer.observe(rail);
    measure();
    paint();
    const landing = spin.current ? items.indexOf(spin.current) : -1;
    if (landing >= 0 && landing !== first && !reduced.matches) void prepareSpin(landing);
    return () => {
      controller.abort();
      gesture.abort();
      observer.disconnect();
      clearTimeout(swipeTimer);
      cancelAnimationFrame(raf);
      show.classList.remove("spinning");
      sync.current = move.current = advance.current = () => {};
      rail.classList.remove("dragging", "gliding");
    };
  }, [keys, root]);
  return { move, advance, visibleIndex };
}
