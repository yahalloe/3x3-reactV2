import type { RefCallback } from "react";

// The browser owns the gesture and snapping. Only remember settled covers.
export const attachFeed: RefCallback<HTMLElement> = el => {
  if (!el) return;
  const mobile = matchMedia("(max-width:700px)");
  const key = "feed:" + el.dataset.shelf;
  const events = new AbortController();
  const options = { signal: events.signal, passive: true };
  let timer = 0;

  function restore() {
    if (!el || !mobile.matches || !el.clientHeight) return;
    let slug: string | null;
    try { slug = sessionStorage.getItem(key); } catch { return; }
    if (!slug) return;
    const cards = Array.from(el.querySelectorAll<HTMLElement>("[data-show]"));
    const index = cards.findIndex(card => card.dataset.show === slug);
    if (index >= 0) el.scrollTop = index * el.clientHeight;
  }

  function remember() {
    if (!el || !mobile.matches || !el.clientHeight) return;
    const page = el.scrollTop / el.clientHeight;
    if (Math.abs(page - Math.round(page)) > 0.02) return;
    const slug = el.querySelectorAll<HTMLElement>("[data-show]")[Math.round(page)]?.dataset.show;
    if (slug) try { sessionStorage.setItem(key, slug); } catch { /* optional */ }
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
