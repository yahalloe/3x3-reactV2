import { posterSizes, stripSizes } from "../lib/posterSizes";
import { getLocalArtwork, type Anime } from "../content/ContentProvider";
import { preferredCover } from "../lib/covers";
import { SavedArtwork } from "./SavedArtwork";

export function FeedCover({ item, count, compact, index }: {
  item: Anime; count: number; compact?: boolean; index: number;
}) {
  const board = compact !== undefined;
  const dense = compact && count === 9;
  return <SavedArtwork className="cover" title=""
    sizes={board ? posterSizes(count, compact) : stripSizes(count)}
    sources={[preferredCover(item.slug,item.cardImageUrl,item.artworkLocked),item.cardImageUrl,item.detailImageUrl,getLocalArtwork(item.slug)]}
    focalX={item.focalX} focalY={item.focalY} priority={index < (dense ? 4 : 1)}
    lazy={index >= (dense ? 6 : 3)} transitionName={"art-"+item.slug}/>;
}
