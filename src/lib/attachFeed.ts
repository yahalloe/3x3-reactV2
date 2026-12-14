import type { RefCallback } from "react";

// Keep positions only for in-app navigation. A fresh page starts at the intro.
export const feedPositions = new Map<string, string>();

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
    if (card) el.scrollTop += card.getBoundingClientRect().top - el.getBoundingClientRect().top;
  }

  function remember() {
    if (!el || !mobile.matches || !el.clientHeight) return;
    if (el.scrollTop < 2) {
      feedPositions.delete(key);
      return;
    }
    const top = el.getBoundingClientRect().top;
    const slug = Array.from(el.querySelectorAll<HTMLElement>("[data-show]"))
      .find(card => Math.abs(card.getBoundingClientRect().top - top) < 2)?.dataset.show;
    if (slug) feedPositions.set(key, slug);
  }

  restore();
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
