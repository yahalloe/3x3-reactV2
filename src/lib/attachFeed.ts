import type { RefCallback } from "react";

import { rememberPosition, savedPosition } from "./archivePosition";

// Keep other shelves in memory only for the current session.
export const feedPositions = new Map<string, string>();
const saved = savedPosition();
if (saved?.cover) feedPositions.set(saved.shelf, saved.cover);

// The browser owns the gesture and snapping. Only remember settled covers.
export const attachFeed: RefCallback<HTMLElement> = el => {
  if (!el) return;
  const mobile = matchMedia("(max-width:700px)");
  const key = el.dataset.shelf ?? "";
  const events = new AbortController();
  const options = { signal: events.signal, passive: true };
  let timer = 0;

  function restore() {
    if (!el || !mobile.matches || !el.clientHeight) return;
    const slug = feedPositions.get(key);
    if (!slug) return;
    const cards = Array.from(el.querySelectorAll<HTMLElement>("[data-show]"));
    const card = cards.find(item => item.dataset.show === slug);
    if (card?.dataset.first) el.scrollTop = 0;
    else if (card) el.scrollTop += card.getBoundingClientRect().top - el.getBoundingClientRect().top;
  }

  function remember() {
    if (!el || !mobile.matches || !el.clientHeight) return;
    const active = el.getAttribute("aria-hidden") === "false";
    if (el.scrollTop < 2) {
      feedPositions.delete(key);
      if (active) rememberPosition(key, { cover: undefined });
      return;
    }
    const top = el.getBoundingClientRect().top;
    const slug = Array.from(el.querySelectorAll<HTMLElement>("[data-show]"))
      .find(card => Math.abs(card.getBoundingClientRect().top - top) < 2)?.dataset.show;
    if (slug) {
      feedPositions.set(key, slug);
      if (active) rememberPosition(key, { cover: slug });
    }
  }

  restore();
  window.addEventListener("pagehide", remember, options);
  mobile.addEventListener("change", restore, options);
  const observer = new MutationObserver(restore);
  observer.observe(el, { childList: true, attributes: true, attributeFilter: ["hidden"] });
  if ("onscrollend" in el) {
    el.addEventListener("scrollend", remember, options);
  } else {
    const target: HTMLElement = el as HTMLElement;
    target.addEventListener("scroll", () => {
      clearTimeout(timer);
      timer = window.setTimeout(remember, 150);
    }, options);
  }
  return () => {
    observer.disconnect();
    events.abort();
    clearTimeout(timer);
  };
};
