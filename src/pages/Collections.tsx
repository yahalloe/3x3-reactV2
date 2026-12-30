import { Link } from "react-router-dom";
import { Footer } from "../components/Footer";
import { Icon, Mark } from "../components/ArchiveIcon";
import { useContent } from "../content/ContentProvider";
import { label } from "../lib/archiveLabels";
import { collectionPath } from "../lib/publicNavigation";
import { FeedCover } from "../components/FeedCover";
export function Collections() {
  const { collections, getAnimeForCollection } = useContent();
  return (
    <>
      <main id="collections">
        <div className="intro wrap">
          <h1>
            All <Mark>collections</Mark>
          </h1>
        </div>
        <div>
          {collections
            .filter((c) => c.isPublished && !c.deletedAt)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((c, shelfIndex) => {
              const items = getAnimeForCollection(c.slug);
              return (
                <Link key={c.slug} className="shelf" data-tint={c.slug} to={collectionPath(c.slug)}>
                  <div className="wrap">
                    <div>
                      <h2>{label(c)} 3×3</h2>
                      <p>{c.description}</p>
                      <small>
                        {items.length} {items.length === 1 ? "show" : "shows"}
                      </small>
                    </div>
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
                  </div>
                </Link>
              );
            })}
        </div>
        <div className="wrap" style={{ paddingTop: 20 }}>
          <Link className="history-link" to="/history">
            See how my 3×3 has changed
            <Icon name="chevron-right" />
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
