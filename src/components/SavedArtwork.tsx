import { responsivePoster } from "../lib/responsive";
import { useEffect, useRef, useState } from "react";
import { ArtworkPlaceholder } from "./ArtworkPlaceholder";

type Props = {
  sizes?: string; transitionName?: string; sources: (string | null | undefined)[];
  title: string; fit?: "cover" | "contain"; focalX?: number; focalY?: number;
  priority?: boolean; lazy?: boolean; className?: string; deferMobile?: boolean;
};

export function SavedArtwork(props: Props) {
  const sources = [...new Set(props.sources.filter((url): url is string => Boolean(url)))];
  return <ArtworkImage key={JSON.stringify(sources)} {...props} sources={sources} />;
}

function ArtworkImage({ sizes, transitionName, sources, title, fit = "cover", focalX = 50, focalY = 50,
  priority = false, lazy = false, className = "aspect-square", deferMobile }: Props) {
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState<string>();
  const [failedVariant, setFailedVariant] = useState<string>();
  const image = useRef<HTMLImageElement>(null);
  const source = sources[index] || undefined;
  const poster = source !== failedVariant && sizes ? responsivePoster(source) : undefined;
  const avif = poster?.avif;
  const webp = poster?.src;
  const [skipAvif,setSkipAvif] = useState<string>();

  useEffect(() => {
    const el = image.current;
    if (!el || !source || loaded === source) return;
    // A prerendered poster may already have completed before hydration.
    const check = () => {
      if (!el.complete) return;
      if (el.naturalWidth) setLoaded(source);
      else if (el.currentSrc.endsWith(".avif")) setSkipAvif(source);
      else if (webp) setFailedVariant(source);
      else setIndex(index + 1);
    };
    el.addEventListener("load",check);
    el.addEventListener("error",check);
    check();
    const timer = lazy ? undefined : window.setTimeout(() => setIndex(index+1),12000);
    return () => {
      el.removeEventListener("load",check);
      el.removeEventListener("error",check);
      clearTimeout(timer);
    };
  }, [source, loaded, lazy, webp, skipAvif, index]);

  return <div className={`relative overflow-hidden bg-zinc-900 ${className}`}
    style={poster?.blur && loaded !== source ? {backgroundImage:'url('+poster.blur+')',backgroundSize:'cover'} : undefined}>
    {!source && <ArtworkPlaceholder loading={false} className="h-full w-full" />}
    {source && <picture>
      {deferMobile && <source media="(max-width:700px) and (scripting: enabled)" srcSet={poster?.blur || "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="}/>}
      {avif && skipAvif !== source && <source type="image/avif" srcSet={avif} sizes={sizes}/>}
      <img ref={image} srcSet={poster?.srcSet} sizes={poster ? sizes : undefined} src={webp ?? source}
        alt={title} decoding="async" loading={lazy ? "lazy" : "eager"} fetchPriority={priority ? "high" : "auto"}
        style={{viewTransitionName:transitionName, objectPosition: `${focalX}% ${focalY}%`}}
        className={`absolute inset-0 h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"} opacity-100`}/>
    </picture>}
  </div>;
}
