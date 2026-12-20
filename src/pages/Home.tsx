import { useLayoutEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useContent } from "../content/ContentProvider";
import { collectionPath } from "../lib/publicNavigation";
import { label, notes } from "../lib/archiveLabels";
import { rememberPosition, savedPosition } from "../lib/archivePosition";
import { useEnhanced } from "../lib/useEnhanced";
import { Mark, ShelfIcon } from "../components/ArchiveIcon";
import { FeedCover } from "../components/FeedCover";
import { ShelfActions } from "../components/ShelfActions";
import { Footer } from "../components/Footer";
import { NotFound } from "./NotFound";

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
  useLayoutEffect(() => {
    if (!active) return;
    const saved = savedPosition();
    if (saved?.shelf === active)
      window.scrollTo({ top: saved.top ?? 0, behavior: "instant" });
    const save = () => rememberPosition(active, { top: window.scrollY });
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
  const title =
    active === "favorites"
      ? settings.homeTitle
          .replace(/yahalloe?['’]s/i, "Yahallo’s")
          .replace(/\s*3[x×]3$/i, "")
      : label(current);
  const toggle = compact ? "Show large cards" : "Show compact grid";
  return (
    <>
      <main>
        <section className="intro">
          <div className="wrap">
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
                  aria-label={label(c)}
                  title={label(c)}
                  aria-current={active === c.slug ? "page" : undefined}
                  to={collectionPath(c.slug)}
                >
                  <ShelfIcon slug={c.slug} />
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
                <Link to={"/anime/" + a.slug} data-show={a.slug}>
                  <FeedCover
                    item={a}
                    immersive={false}
                    grid={false}
                    index={i}
                  />
                  <span className="name">{a.title}</span>
                  <span className="note">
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
