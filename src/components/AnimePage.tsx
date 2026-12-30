import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useRef, useEffect, type CSSProperties } from "react";
import { Footer } from "./Footer";
import { NotFound } from "../pages/NotFound";
import { type Anime, getLocalArtwork, useContent } from "../content/ContentProvider";
import { preferredPortrait } from "../lib/covers";
import { detailSizes } from "../lib/posterSizes";
import { PageSkeleton } from "./PageSkeleton";
import { SavedArtwork } from "./SavedArtwork";
import { OpinionText } from "./OpinionText";
import { knownMalId } from "../lib/jikan";
import { collectionPath } from "../lib/publicNavigation";
import { rememberPosition } from "../lib/archivePosition";
import { label, notes } from "../lib/archiveLabels";
import { Icon } from "./ArchiveIcon";
import { posterCopies, useCarousel } from "../lib/useCarousel";
import { boardPoster, followPoster, showPoster } from "../lib/posterTransition";
import { Synopsis } from "./Synopsis";

const detailCover = (item: Anime) =>
  preferredPortrait(item.slug, item.detailImageUrl || item.cardImageUrl, item.artworkLocked) ||
  item.detailImageUrl || item.cardImageUrl;

export function AnimePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { getAnime, getCollection, getAnimeForCollection, loading } =
    useContent();
  const anime = getAnime(id ?? "");
  const list = anime ? getAnimeForCollection(anime.collectionSlug) : [];
  const index = list.findIndex((a) => a.id === anime?.id);
  const count = list.length;
  const root = useRef<HTMLElement>(null);
  const { move, advance, visibleIndex } = useCarousel(root, list, index, state?.spin);
  useEffect(() => {
    if (anime && !loading)
      rememberPosition(anime.collectionSlug, {
        lastAnime: anime.slug,
        cover: anime.slug,
      });
  }, [anime, loading]);
  if (!anime || index < 0) return loading ? <PageSkeleton /> : <NotFound />;
  const shelf = getCollection(anime.collectionSlug);
  const visible = list[visibleIndex] ?? anime;
  const mal = knownMalId(visible.slug);
  const single = count === 1;
  const sequence = Array.from(
    { length: count * posterCopies(count) },
    (_, i) => list[i % count],
  );
  const note = visible.editorNote || notes[visible.slug];
  return (
    <>
      <main ref={root} id="show" className="wrap">
        <nav className="show-top">
          <Link
            className="back"
            to={collectionPath(anime.collectionSlug)}
            onClick={(event) =>
              followPoster(event, navigate, document.querySelector<HTMLElement>(showPoster), boardPoster(visible.slug))
            }
          >
            <Icon name="arrow-left" />
            {shelf ? label(shelf) : "Archive"} 3×3
          </Link>
          <span className="position">
            {visibleIndex + 1} / {count}
          </span>
        </nav>
        <div className="show-layout">
          <section
            className="carousel"
            aria-label="Shows in this collection"
            aria-roledescription="carousel"
          >
            <div className="poster-window">
              <div
                className={single ? "rail solo" : "rail"}
                tabIndex={single ? -1 : 0}
                aria-label="Show artwork"
              >
                {sequence.map((item, i) => {
                  const selected = i === visibleIndex;
                  return (
                    <div
                      key={i + "-" + item.slug}
                      className="frame"
                      aria-hidden={!selected}
                    >
                      <SavedArtwork className="entry-image"
                        title={selected ? item.title : ""}
                        priority={selected}
                        lazy={!selected}
                        sizes={detailSizes(detailCover(item))}
                        sources={[
                          detailCover(item),
                          item.detailImageUrl,
                          item.cardImageUrl,
                          getLocalArtwork(item.slug),
                        ]}
                        focalX={item.focalX}
                        focalY={item.focalY}
                      />
                      <span className="shade" />
                    </div>
                  );
                })}
              </div>
              {!single &&
                [-1, 1].map((delta) => {
                  const name =
                    (delta < 0 ? "Previous show, " : "Next show, ") +
                    list[(index + delta + count) % count].title;
                  return (
                    <button
                      key={delta}
                      className={delta < 0 ? "previous" : "next"}
                      title={name}
                      aria-label={name}
                      onClick={() => advance.current(delta)}
                    />
                  );
                })}
            </div>
            {!single && (
              <div className="dots">
                {list.map((a, i) => (
                  <button
                    key={a.slug}
                    aria-current={i === visibleIndex ? true : undefined}
                    title={a.title}
                    aria-label={"Show " + a.title}
                    onClick={() => move.current(i)}
                  />
                ))}
              </div>
            )}
          </section>
          <article key={visible.slug} className="show-text" aria-live="polite">
            <h1 style={{ "--length": visible.title.length } as CSSProperties}>{visible.title}</h1>
            {note && (
              <div className="reflection">
                <h2>Archive note</h2>
                {typeof note === "string" ? <OpinionText text={note} /> : note}
              </div>
            )}
            {visible.synopsis && (
              <>
                <h2>Synopsis</h2>
                <Synopsis text={visible.synopsis} />
              </>
            )}
            <div className="services actions">
              {mal && (
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={"https://myanimelist.net/anime/" + mal}
                >
                  MyAnimeList
                  <Icon name="arrow-up-right" />
                </a>
              )}
              {visible.streamingProviders.map((provider) => {
                const netflix = provider === "netflix";
                return (
                  <a
                    key={provider}
                    target="_blank"
                    rel="noreferrer"
                    href={
                      (netflix
                        ? "https://www.netflix.com/search?q="
                        : "https://www.crunchyroll.com/search?q=") +
                      encodeURIComponent(visible.title)
                    }
                  >
                    {netflix ? "Netflix" : "Crunchyroll"}
                    <Icon name="arrow-up-right" />
                  </a>
                );
              })}
            </div>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
