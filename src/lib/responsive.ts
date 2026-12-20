import posters from "./posters.json";

type Poster = { base: string; widths: number[]; avif?: string; blur?: string };
const manifest: Record<string, Poster> = posters;

export function responsivePoster(source: string | undefined) {
  const item = source && Object.hasOwn(manifest, source) ? manifest[source] : undefined;
  if (!item) return;
  const candidates = (prefix:string, extension:string) => item.widths
    .map(width => prefix + "-" + width + "." + extension + " " + width + "w").join(", ");
  return {
    src: item.base + "-" + item.widths[item.widths.length - 1] + ".webp",
    srcSet: candidates(item.base,"webp"),
    avif: item.avif ? candidates(item.avif,"avif") : undefined,
    blur: item.blur,
  };
}
