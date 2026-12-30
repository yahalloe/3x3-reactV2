import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useContent } from "../content/ContentProvider";
import { hapticTick } from "../lib/haptics";
import { collectionPath } from "../lib/publicNavigation";
import { boardTitle, cardExcerpt, label, notes } from "../lib/archiveLabels";
import { rememberPosition, savedPosition } from "../lib/archivePosition";
import { loadDetail } from "../lib/detailPage";
import { afterFirstLoad } from "../lib/initialRefresh";
import { followPoster, showPoster } from "../lib/posterTransition";
import { keepThumbnail } from "../lib/thumbnail";
import { useEnhanced } from "../lib/useEnhanced";
import { Mark } from "../components/ArchiveIcon";
import { FeedCover } from "../components/FeedCover";
import { ShelfActions } from "../components/ShelfActions";
import { Footer } from "../components/Footer";
import { NotFound } from "./NotFound";

function CardTeaser({ text }: { text: string }) {
  const copy = useRef<HTMLSpanElement>(null);
  const [lastWord, setLastWord] = useState(-1);

  useLayoutEffect(() => {
    const block = copy.current;
    if (!block) return;
    // Measure the uncut copy so resizing and font loading can change the break
    // without the hover animation itself triggering a new measurement.
    const measure = () => {
      const lineHeight = parseFloat(getComputedStyle(block).lineHeight);
      const overflow = Array.from(block.children).findIndex(
        word => Math.round((word as HTMLElement).offsetTop / lineHeight) >= 2
      );
      setLastWord(overflow > 0 ? overflow - 1 : -1);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(block);
    void document.fonts.ready.then(() => { if (block.isConnected) measure(); });
    return () => observer.disconnect();
  }, [text]);

  return <span className="note card-teaser">
    <span className="teaser-copy" ref={copy}>
      {text.split(/\s+/).map((word, index) => (
        <Fragment key={index}>
          {index > 0 && " "}<span className={index === lastWord ? "teaser-end" : undefined}>{word}</span>
        </Fragment>
      ))}
    </span>
  </span>;
}

export function Home() {
  const { settings, collections, getAnimeForCollection, loading } =
    useContent();
  const { pathname, search } = useLocation();
  const key =
    pathname === "/"
      ? new URLSearchParams(search).get("shelf") || "favorites"
      : pathname.split("/").pop();
  const shelves = collections
    .filter((c) => c.isPublished && !c.deletedAt)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const current =
    shelves.find((c) => c.slug === key) ??
    (pathname === "/" ? shelves[0] : undefined);
  const active = current?.slug;
  const [small, setSmall] = useState(() => {
    if (import.meta.env.SSR) return true;
    try {
      return localStorage.getItem("archive.compact") !== "false";
    } catch {
      return true;
    }
  });
  const compact = !useEnhanced() || small;
  const navigate = useNavigate();
  // Opening a show should not have to wait for its code.
  useEffect(() => afterFirstLoad(() => { loadDetail().catch(() => { /* The link retries. */ }); }), []);
  useLayoutEffect(() => {
    if (!active) return;
    const saved = savedPosition();
    if (saved?.shelf === active)
      window.scrollTo({ top: saved.top ?? 0, behavior: "instant" });
    const save = () => rememberPosition(active, { top: window.scrollY });
    // Reloading reopens this shelf even if the visitor never scrolls.
    rememberPosition(active, {});
    let timer = 0;
    const onScroll = () => {
      clearTimeout(timer);
      timer = window.setTimeout(save, 100);
    };
    window.addEventListener("scroll", onScroll);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      save();
    };
  }, [active]);
  if (!current)
    return loading ? <main role="status">Loading…</main> : <NotFound />;
  const items = getAnimeForCollection(current.slug);
  const title = boardTitle(current, settings.homeTitle);
  const toggle = compact ? "Show large cards" : "Show compact grid";
  return (
    <>
      <main>
        <section className="intro">
          <div className="wrap home-intro">
            <h1>
              {title} <Mark>3×3</Mark>
            </h1>
            <p className="description">{current.description}</p>
          </div>
        </section>
        <section className="wrap" id="collection">
          <div className="toolbar">
            <nav aria-label="Select a collection">
              {shelves.map((c) => (
                <Link
                  key={c.slug}
                  data-shelf={c.slug}
                  onClick={active === c.slug ? undefined : hapticTick}
                  aria-current={active === c.slug ? "page" : undefined}
                  to={collectionPath(c.slug)}
                >
                  {label(c)}
                </Link>
              ))}
            </nav>
            <div className="actions">
              {items.length > 1 && (
                <button
                  id="layout"
                  aria-label={toggle}
                  title={toggle}
                  onClick={() => {
                    setSmall(!compact);
                    try {
                      localStorage.setItem("archive.compact", String(!compact));
                    } catch {
                      /* optional */
                    }
                  }}
                >
                  <svg className="icon" aria-hidden="true" viewBox="0 0 24 24">
                    <path
                      d={
                        compact
                          ? "M3 3h18v7H3zM3 14h18v7H3z"
                          : "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"
                      }
                    />
                  </svg>
                </button>
              )}
              <ShelfActions
                key={current.slug}
                slug={current.slug}
                slots={items}
                title={label(current)}
              />
            </div>
          </div>
          <ul
            className={"grid" + (compact ? " compact" : "")}
            data-count={items.length}
            aria-label={label(current)}
          >
            {items.map((a, i) => (
              <li key={a.slug}>
                <Link
                  to={"/anime/" + a.slug}
                  data-show={a.slug}
                  onClick={(event) => {
                    const cover = event.currentTarget.querySelector<HTMLElement>(".cover");
                    keepThumbnail(cover?.querySelector("img"));
                    followPoster(event, navigate, cover, showPoster);
                  }}
                >
                  <FeedCover
                    item={a}
                    count={items.length}
                    compact={compact}
                    index={i}
                  />
                  <span className="name">{a.title}</span>
                  <CardTeaser text={cardExcerpt(a.editorNote) || notes[a.slug] || a.synopsis.slice(0, 100)} />
                  <span className="note card-caption">
                    {notes[a.slug] || a.synopsis.slice(0, 100)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {!items.length && <p>No shows yet.</p>}
        </section>
      </main>
      <Footer />
    </>
  );
}
