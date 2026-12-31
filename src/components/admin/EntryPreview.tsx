import { type AnimeForm } from "../../lib/editorPayloads";
import { label, notes } from "../../lib/archiveLabels";
import type { Anime, Collection } from "../../content/ContentProvider";
import { SavedArtwork } from "../SavedArtwork";
import { OpinionText } from "../OpinionText";
import { preferredCover, preferredPortrait } from "../../lib/covers";
import { ShelfIcon } from "../ArchiveIcon";

export function PosterFan({ library }: { library: Anime[] }) {
  const favorites = library.filter((a) => a.collectionSlug === "favorites").slice(0, 3);
  return (
    <div className="poster-fan" aria-hidden="true">
      {favorites.map((a) => (
        <SavedArtwork
          key={a.id}
          sizes="150px"
          className="fan-cover"
          title=""
          sources={[preferredCover(a.slug, a.cardImageUrl, a.artworkLocked), a.cardImageUrl]}
        />
      ))}
    </div>
  );
}

export function EntryPreview({
  form,
  shelf,
  library,
  expanded = false,
}: {
  form: AnimeForm;
  shelf?: Collection;
  library: Anime[];
  expanded?: boolean;
}) {
  const detail = form.detailImageUrl || form.cardImageUrl;
  const source = expanded ? preferredPortrait(form.slug, detail, form.artworkLocked) ?? detail : form.cardImageUrl;
  const note = form.editorNote || notes[form.slug];
  if (!source && !expanded)
    return (
      <aside className="entry-invite">
        <PosterFan library={library} />
        <h3>{form.title || "Your next pick"}</h3>
        <p>
          {form.title
            ? "Choose artwork to preview this show."
            : "Pick a show from the catalog to see its cover here."}
        </p>
      </aside>
    );
  return (
    <article className={expanded ? "entry-proof expanded" : "entry-proof"}>
      {source && (
        <SavedArtwork
          sizes="320px"
          className="proof-art"
          title={form.title}
          sources={[source, form.cardImageUrl]}
          focalX={form.focalX}
          focalY={form.focalY}
        />
      )}
      <div>
        {shelf && (
          <p className="proof-shelf">
            <ShelfIcon slug={shelf.slug} />
            {label(shelf)}
            {form.sortOrder >= 0 && <span> · Spot {form.sortOrder + 1}</span>}
          </p>
        )}
        <h3>{form.title || "Untitled show"}</h3>
        {note && (
          <section className="proof-note">
            <h4>Archive note</h4>
            <OpinionText text={note} />
          </section>
        )}
        {expanded && form.synopsis && (
          <section>
            <h4>Synopsis</h4>
            <p>{form.synopsis}</p>
          </section>
        )}
        {expanded && !!form.streamingProviders.length && (
          <p className="capitalize">{form.streamingProviders.join(" · ")}</p>
        )}
      </div>
    </article>
  );
}
