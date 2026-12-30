import { responsivePoster } from "./responsive";

// Match .wrap, .grid, .strip, .frame and .past-art in archive.css. The browser applies device pixel ratio.

// Artwork wider than its frame is cropped at the sides, so it is drawn wider than the frame itself.
function cover(source: string | null | undefined) {
  const poster = responsivePoster(source ?? undefined);
  const art = poster?.width ? poster.width / poster.height : 0;
  return (width: string, frame: number) => art > frame ? `calc(${width} * ${(art / frame).toFixed(2)})` : width;
}

export function posterSizes(count: number, compact: boolean, source?: string | null) {
  const fit = cover(source);
  if (count === 1) return `(max-width: 1100px) ${fit("min(91vw, 640px)", 4/3)}, ${fit("min(86vw, 640px)", 4/3)}`;
  const mobile = compact && count === 9 ? fit("calc((91vw - 16px) / 3)", 3/4)
    : compact && count === 8 ? fit("calc((91vw - 8px) / 2)", 1.3) : fit("91vw", 1.42);
  const larger = count === 8
    ? `(max-width: 900px) ${fit("calc((91vw - 42px) / 4)", 3/4)}, (max-width: 1100px) ${fit("calc((91vw - 54px) / 4)", 4/5)}, ${fit("min(21.5vw - 13px, 297px)", 4/5)}`
    : `(max-width: 900px) ${fit("calc((91vw - 28px) / 3)", 1.25)}, (max-width: 1100px) ${fit("calc((91vw - 36px) / 3)", 16/9)}, ${fit("min((86vw - 36px) / 3, 402px)", 16/9)}`;
  return '(max-width: 640px) ' + mobile + ', ' + larger;
}

export function stripSizes(count: number, source?: string | null) {
  const gaps = (count - 1) * 3;
  const fit = (width: string) => cover(source)(width, 2.23 / count);
  return '(max-width: 640px) ' + fit(`calc((91vw - ${gaps}px) / ${count})`) +
    ', (max-width: 1100px) ' + fit(`calc((45.5vw - ${12 + gaps}px) / ${count})`) +
    ', ' + fit(`calc((min(43vw, 620px) - ${12 + gaps}px) / ${count})`);
}

export function detailSizes(source?: string | null) {
  const fit = cover(source);
  return `(max-width: 640px) ${fit("63vw", 5/7.6)}, (max-width: 820px) ${fit("48vw", 5/7.6)}, ${fit("min(33vw, 472px)", 5/7)}`;
}

export function historySizes(source?: string | null) {
  const fit = cover(source);
  return `(max-width: 1100px) ${fit("30vw", 1.25)}, ${fit("min(28vw, 402px)", 1.25)}`;
}
