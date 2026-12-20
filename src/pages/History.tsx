import { Mark } from "../components/ArchiveIcon";
import original from "../../scripts/original-art.json";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Footer } from "../components/Footer";
import { SavedArtwork } from "../components/SavedArtwork";
import { useContent } from "../content/ContentProvider";
import { preferredCover } from "../lib/covers";

// Source: the original archive in commit 22364b9, September 8, 2026.
export function History() {
  const { getAnimeForCollection, getAnime, loading } = useContent();
  const [past, setPast] = useState(true);
  useEffect(() => {
    document.title = "3×3 history · Yahallo";
  }, []);
  const current = getAnimeForCollection("favorites").map((a) => ({
    slug: a.slug,
    title: a.title,
    image:
      preferredCover(a.slug, a.cardImageUrl, a.artworkLocked) || a.cardImageUrl,
  }));
  const other = past ? current : original;
  return (
    <>
      <main id="history" className="wrap">
        <div className="intro">
          <h1>
            3×3 <Mark>history</Mark>
          </h1>
        </div>
        <div className="history-dates flex">
          <button
            type="button"
            aria-pressed={past}
            onClick={() => setPast(true)}
          >
            September 2026
          </button>
          <button
            type="button"
            aria-pressed={!past}
            onClick={() => setPast(false)}
          >
            Today
          </button>
        </div>
        <p
          className="description"
          style={{ textAlign: "center", marginBottom: 20 }}
        >
          {loading
            ? "Loading current picks…"
            : original.length === current.length &&
                original.every((a, i) => current[i]?.slug === a.slug)
              ? "Same nine picks, same positions. Switch dates to compare the artwork."
              : "Highlighted picks only appear in this lineup."}
        </p>
        <div className="history-grid">
          {(past ? original : current).map((item, i) => {
            const changed =
              !loading && !other.some((a) => a.slug === item.slug);
            const content = (
              <>
                <SavedArtwork
                  sources={[item.image]}
                  sizes="(max-width:700px) 30vw, 240px"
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
                data-changed={changed}
                to={"/anime/" + item.slug}
              >
                {content}
              </Link>
            ) : (
              <div key={item.slug} data-changed={changed}>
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
