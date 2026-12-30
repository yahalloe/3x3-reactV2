import { Mark } from "../components/ArchiveIcon";
import original from "../../scripts/original-art.json";
import years from "../../scripts/history.json";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Footer } from "../components/Footer";
import { SavedArtwork } from "../components/SavedArtwork";
import { useContent } from "../content/ContentProvider";
import { historySizes } from "../lib/posterSizes";
import { preferredCover } from "../lib/covers";
import { compareLineups, lineups } from "../lib/lineups";

// Source: the original archive in commit 22364b9, September 8, 2026.
const start = { label: "September 2026", shows: original };

export function History() {
  const { getAnimeForCollection, getAnime } = useContent();
  const [selected, setSelected] = useState(start.label);
  useEffect(() => {
    document.title = "3×3 history · Yahallo";
  }, []);
  const today = {
    label: "Today",
    shows: getAnimeForCollection("favorites").map((a) => ({
      slug: a.slug,
      title: a.title,
      image:
        preferredCover(a.slug, a.cardImageUrl, a.artworkLocked) || a.cardImageUrl,
    })),
  };
  const all = lineups([start, ...years], today);
  const { shown, changed, summary } = compareLineups(all, selected);
  return (
    <>
      <main id="history" className="wrap">
        <div className="intro">
          <h1>
            3×3 <Mark>history</Mark>
          </h1>
        </div>
        <div className="history-dates flex">
          {all.map(({ label }) => (
            <button
              key={label}
              type="button"
              aria-pressed={label === shown.label}
              onClick={() => setSelected(label)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="description">{summary}</p>
        <div className="history-grid">
          {shown.shows.map((item, i) => {
            const content = (
              <>
                <SavedArtwork
                  sources={[item.image]}
                  sizes={historySizes(item.image)}
                  className="past-art"
                  title=""
                  lazy={i > 2}
                />
                <strong className="name">{item.title}</strong>
              </>
            );
            return getAnime(item.slug) ? (
              <Link
                key={item.slug}
                data-changed={changed.has(item.slug)}
                to={"/anime/" + item.slug}
              >
                {content}
              </Link>
            ) : (
              <div key={item.slug} data-changed={changed.has(item.slug)}>
                {content}
              </div>
            );
          })}
        </div>
      </main>
      <Footer />
    </>
  );
}
