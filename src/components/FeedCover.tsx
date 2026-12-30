import { posterSizes, stripSizes } from "../lib/posterSizes";
import { getLocalArtwork, type Anime } from "../content/ContentProvider";
import { preferredCover } from "../lib/covers";
import { framing } from "../lib/framing";
import { SavedArtwork } from "./SavedArtwork";

export function FeedCover({ item, count, compact, index }: {
  item: Anime; count: number; compact?: boolean; index: number;
}) {
  const board = compact !== undefined;
  const dense = compact && count === 9;
  const source = preferredCover(item.slug,item.cardImageUrl,item.artworkLocked) || item.cardImageUrl;
  return <SavedArtwork className="cover" title=""
    sizes={board ? posterSizes(count, compact, source) : stripSizes(count, source)}
    sources={[source,item.cardImageUrl,item.detailImageUrl,getLocalArtwork(item.slug)]}
    {...(board ? framing(item) : { focalX: item.focalX, focalY: item.focalY })} priority={index < (dense ? 4 : 1)}
    lazy={index >= (dense ? 6 : 3)}/>;
}
