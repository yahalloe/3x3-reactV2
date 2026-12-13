import type { RefCallback } from "react";

// A drag owns one page. Dragging through 80% of the cover commits even before lift-off.
export const attachFeed: RefCallback<HTMLElement> = node => {
  if (!node) return;
  const el = node;

  const mobile = matchMedia("(max-width:700px)");
  const reduced = matchMedia("(prefers-reduced-motion:reduce)");
  const events = new AbortController();
  const options = { signal: events.signal, passive: false };
  let x = 0, y = 0, origin = 0, height = 0;
  let tracking = false, dragging = false, committed = false;
  let suppressUntil = 0, frame = 0, timer = 0;
  let wheel = false, distance = 0;

  // Keep the visible show stable when returning from details or resizing.
  const shelf=el.dataset.shelf;
  const key="feed:"+shelf;
  let last="";
  try{last=sessionStorage.getItem(key)??""}catch{ /* optional */ }
  let previousHeight=0;
  const observer=new ResizeObserver(()=>{
    if(!mobile.matches || !el.clientHeight || previousHeight===el.clientHeight)return;
    previousHeight=el.clientHeight;
    const cards=Array.from(el.querySelectorAll<HTMLElement>("[data-show]"));
    const index=cards.findIndex(card=>card.dataset.show===last);
    if(index>=0)el.scrollTop=index*el.clientHeight;
  });
  observer.observe(el);
  // A tap can precede the final scroll event.
  el.addEventListener("click",e=>{
    const slug=e.target instanceof Element?e.target.closest<HTMLElement>("[data-show]")?.dataset.show:null;
    if(slug && !e.defaultPrevented)try{sessionStorage.setItem(key,slug)}catch{ /* optional */ }
  },{signal:events.signal});
  el.addEventListener("scroll",()=>{
    if(!mobile.matches || !el.clientHeight)return;
    const page=el.scrollTop/el.clientHeight;
    if(Math.abs(page-Math.round(page))>.01)return;
    const slug=el.querySelectorAll<HTMLElement>("[data-show]")[Math.round(page)]?.dataset.show;
    if(!slug||last===slug)return;
    last=slug;
    try{sessionStorage.setItem(key,slug)}catch{ /* optional */ }
  },{signal:events.signal});
  function begin() {
    cancelAnimationFrame(frame);
    height = el.clientHeight;
    origin = Math.round(el.scrollTop / height) * height;
    committed = false;
  }
  function settle(target: number) {
    const from = el.scrollTop;
    const start = performance.now();
    cancelAnimationFrame(frame);
    function tick(now: number) {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (now-start)/240));
      el.scrollTop = from + (target-from)*(1-(1-t)**3);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    tick(start);
  }
  function move(delta: number) {
    if (committed) return;
    const offset = Math.max(-origin, Math.min(el.scrollHeight-height-origin, delta));
    el.scrollTop = origin + offset;
    if (Math.abs(offset) >= height * 0.8) {
      committed = true;
      settle(origin + Math.sign(offset)*height);
    }
  }
  function end() {
    if (dragging) {
      suppressUntil = performance.now()+350;
      if (!committed) settle(origin);
    }
    tracking = dragging = false;
  }
  el.addEventListener("touchstart", e => {
    if (e.touches.length !== 1 || !mobile.matches) return end();
    clearTimeout(timer);
    wheel = false;
    suppressUntil = 0;
    tracking = true;
    x = e.touches[0].clientX;
    y = e.touches[0].clientY;
  }, options);
  el.addEventListener("touchmove", e => {
    if (!tracking || e.touches.length !== 1) return;
    const dy = y-e.touches[0].clientY;
    if (!dragging) {
      if (Math.abs(dy)<5) return;
      if (Math.abs(dy)<Math.abs(x-e.touches[0].clientX)) { tracking=false; return; }
      begin();
      dragging=true;
    }
    if (e.cancelable) e.preventDefault();
    move(dy);
  }, options);
  el.addEventListener("touchend", end, options);
  el.addEventListener("touchcancel", end, options);
  el.addEventListener("click", e => {
    if (e.detail && performance.now()<suppressUntil) e.preventDefault();
  }, {...options,capture:true});
  el.addEventListener("wheel", e => {
    if (!mobile.matches || e.ctrlKey || tracking || !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (!wheel) { begin(); distance=0; wheel=true; }
    distance += e.deltaY * (e.deltaMode===1 ? 16 : e.deltaMode===2 ? height : 1);
    move(distance);
    clearTimeout(timer);
    timer=window.setTimeout(()=>{
      if (!committed) settle(origin);
      wheel=false;
    },220);
  }, options);
  return () => {
    observer.disconnect();
    events.abort();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
};


