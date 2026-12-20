import { useEnhanced } from "../lib/useEnhanced";
import { useLayoutEffect, useRef, useState } from "react";
import { getLocalArtwork, type Anime } from "../content/ContentProvider";
import { preferredCover } from "../lib/covers";
import { SavedArtwork } from "./SavedArtwork";

// Native lazy loading can reach several screens away, even across inactive shelves.
export function FeedCover({ item, immersive, grid, index }: {
  item: Anime; immersive: boolean; grid: boolean; index: number;
}) {
  const enhanced = useEnhanced();
  const marker = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const el = marker.current;
    if (!immersive || !el || ready) return;
    const root = el.closest("section");
    if (!root || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setReady(true);
    }, { root, rootMargin: "0px 0px " + Math.max(0,root.clientHeight - 2) + "px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [immersive, ready]);
  if (immersive && index >= 2 && !ready && "IntersectionObserver" in window) {
    return <span ref={marker} aria-hidden="true" className="cover" />;
  }
  return <SavedArtwork className="cover" title=""
    sizes={grid ? "32vw" : "(max-width:700px) 100vw, (max-width:1050px) 30vw, 310px"}
    sources={[preferredCover(item.slug,item.cardImageUrl,item.artworkLocked),item.cardImageUrl,item.detailImageUrl,getLocalArtwork(item.slug)]}
    focalX={item.focalX} focalY={item.focalY} priority={index === 0}
    deferMobile={!enhanced && index >= 2} lazy={!immersive && index >= 2} transitionName={"art-"+item.slug}/>;
}
