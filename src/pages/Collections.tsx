import { Link } from "react-router-dom";
import { Footer } from "../components/Footer";
import { Icon, Mark, ShelfIcon } from "../components/ArchiveIcon";
import { useContent } from "../content/ContentProvider";
import { label } from "../lib/archiveLabels";
import { collectionPath } from "../lib/publicNavigation";
import { FeedCover } from "../components/FeedCover";
export function Collections() {
  const { collections, getAnimeForCollection } = useContent();
  return (
    <>
      <main id="collections" className="wrap">
        <div className="intro">
          <h1>
            All <Mark>collections</Mark>
          </h1>
        </div>
        <div className="shelf-list">
          {collections
            .filter((c) => c.isPublished && !c.deletedAt)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((c, shelfIndex) => {
              const items = getAnimeForCollection(c.slug);
              return (
                <Link key={c.slug} to={collectionPath(c.slug)}>
                  <div className="strip">
                    {items.slice(0, 3).map((item, index) => (
                      <FeedCover
                        key={item.slug}
                        item={item}
                        index={3 * shelfIndex + index}
                        count={Math.min(items.length, 3)}
                      />
                    ))}
                  </div>
                  <h2>
                    <ShelfIcon slug={c.slug} />
                    {label(c)} 3×3
                  </h2>
                  <span>
                    {items.length} {items.length === 1 ? "show" : "shows"}
                  </span>
                </Link>
              );
            })}
        </div>
        <Link className="history-link" to="/history">
          3×3 history
          <Icon name="chevron-right" />
        </Link>
      </main>
      <Footer />
    </>
  );
}
