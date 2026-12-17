import { useEffect, useRef, useState } from "react";
import { ArtworkPlaceholder } from "./ArtworkPlaceholder";

type Props = { transitionName?:string; sources: (string | null | undefined)[]; title: string; fit?: "cover" | "contain"; focalX?: number; focalY?: number; priority?: boolean; lazy?: boolean; className?: string };
/** One browser image request, not a provider lookup or a resolution contest. */
export function SavedArtwork(props: Props) {
  const sources = [...new Set(props.sources.filter((url): url is string => Boolean(url)))];
  return <ArtworkImage key={JSON.stringify(sources)} {...props} sources={sources} />;
}
function ArtworkImage({ transitionName, sources, title, fit = "cover", focalX = 50, focalY = 50, priority = false, lazy = false, className = "aspect-square" }: Props) {
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState<string>();
  const source = sources[index] || undefined;
  const frame = useRef<HTMLDivElement>(null);
  const [wasVisible, setWasVisible] = useState(false);
  // A deferred image can wait indefinitely before the browser starts its request.
  // Start the fallback clock only once it enters the viewport.
  useEffect(() => {
    if (!lazy || wasVisible || !frame.current || loaded === source) return;
    // Adjacent shelves can be intersecting with zero pixels on screen.
    const threshold = 0.01;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.intersectionRatio >= threshold)) setWasVisible(true);
    }, { threshold });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [lazy, wasVisible, loaded, source]);

  useEffect(() => {
    if (!source || loaded === source || (lazy && !wasVisible)) return;
    const timeout = setTimeout(() => setIndex(index + 1), 12000);
    return () => clearTimeout(timeout);
  }, [source, loaded, lazy, wasVisible, index]);
  return <div ref={frame} className={`relative overflow-hidden bg-zinc-900 ${className}`}>
    {loaded !== source || !source ? <div className="absolute inset-0"><ArtworkPlaceholder loading={Boolean(source)} className="h-full w-full" /></div> : null}
    {source && <img key={source} src={source} alt={title} decoding="async" loading={lazy ? "lazy" : "eager"} fetchPriority={priority ? "high" : "auto"}
      onLoad={() => setLoaded(source)} onError={() => setIndex(index + 1)}
      style={{ viewTransitionName:transitionName, objectPosition: `${focalX}% ${focalY}%` }}
      className={`absolute inset-0 h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"} ${loaded === source ? "opacity-100" : "opacity-0"}`} />}
  </div>;
}
