import type { Anime, Collection, SiteSettings } from "../content/ContentProvider";
import type { Draft, Orders } from "./draftStore";
import { draftKey, tidy } from "./draftStore.ts";
import { orderKey } from "./publishChanges.ts";
import { boardPositions, collectionPositions, positionIsAvailable } from "./adminModel.ts";
import { animePayload, changedFields, collectionPayload, restoreAnime, restoreCollection, restoreSettings, settingsPayload, type AnimeForm } from "./editorPayloads.ts";
import { label } from "./archiveLabels.ts";
import { preferredCover } from "./covers.ts";

/** A record as the editor shows it: the published version with your draft on top. */
type Edited<T> = { id: string; form: T; published?: T; draft?: Draft; changes: string[]; stale: boolean };
export type Show = Edited<AnimeForm>;
export type Shelf = Edited<Collection>;
export type SiteText = Edited<SiteSettings>;
export type Layout = { slots: (Show | undefined)[]; overflow: Show[] };

/** Something that keeps a draft from being published, and the field that fixes it. */
export type Problem = { hint: string; label: string; field: "title" | "artwork" | "slug" | "shelf" | "stale" };
/** One line in the list of things that Publish would send. */
export type Change = {
  key: string; title: string; detail: string; warning?: string; problem?: Problem; updated?: string;
  show?: Show; kind: "show" | "order" | "collection" | "site"; id: string;
};

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const toSlug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const blankAnime = (id: string): AnimeForm => ({
  id, collectionId: "", slug: "", title: "", cardImageUrl: "", detailImageUrl: "", synopsis: "", streamingProviders: [],
  sortOrder: -1, isPublished: true, editorNote: "", revision: 0, artworkLocked: false, focalX: 50, focalY: 50,
});
export function formFromAnime(entry: Anime): AnimeForm {
  const { slug, artworkLocked: locked } = entry;
  return {
    id: entry.id, collectionId: entry.collectionId, slug, title: entry.title,
    cardImageUrl: preferredCover(slug, entry.cardImageUrl, locked) ?? entry.cardImageUrl,
    detailImageUrl: preferredCover(slug, entry.detailImageUrl, locked) ?? entry.detailImageUrl,
    synopsis: entry.synopsis, streamingProviders: entry.streamingProviders, sortOrder: entry.sortOrder, isPublished: entry.isPublished,
    editorNote: typeof entry.editorNote === "string" ? entry.editorNote : "", revision: entry.revision,
    artworkLocked: locked ?? false, focalX: entry.focalX ?? 50, focalY: entry.focalY ?? 50,
  };
}
const newCollection = (id: string): Collection => ({
  id, slug: "", title: "", eyebrow: "Genre collection", description: "", coverImageUrl: "", sortOrder: -1, isPublished: false, revision: 0,
});

export const settingsId = "true";
export const isHome = (collection: Collection) => collection.slug === "favorites";
/** Only the introduction of Favorites can change. Its heading is the homepage title. */
export const shelfPayload = (form: Collection, home: boolean) => home ? { description: form.description } : collectionPayload(form);

const stale = (draft: Draft | undefined, revision = 0) => !!draft && draft.base !== revision;

export function editedShows(anime: Anime[], drafts: Draft[]): Show[] {
  const own = new Map(drafts.filter(draft => draft.entity === "anime").map(draft => [draft.id, draft]));
  const saved = anime.map((entry): Show => {
    const published = formFromAnime(entry), draft = own.get(entry.id);
    own.delete(entry.id);
    const form = draft ? restoreAnime(published, draft.payload) : published;
    return { id: entry.id, form, published, draft, stale: stale(draft, entry.revision),
      changes: draft ? changedFields(animePayload(published), tidy(animePayload(form))) : [] };
  });
  return [...saved, ...[...own.values()].map((draft): Show => ({
    // A show that was never published goes live when you publish it, whatever an older draft says.
    id: draft.id, form: { ...restoreAnime(blankAnime(draft.id), draft.payload), isPublished: true }, draft, changes: [], stale: stale(draft),
  }))];
}

export function editedShelves(collections: Collection[], drafts: Draft[]): Shelf[] {
  const own = new Map(drafts.filter(draft => draft.entity === "collections").map(draft => [draft.id, draft]));
  const home = collections.filter(isHome);
  const saved = [...home, ...collectionPositions(collections)].map((published): Shelf => {
    const draft = own.get(published.id), first = isHome(published);
    own.delete(published.id);
    const form = !draft ? published : first
      ? { ...published, description: String(draft.payload.description ?? published.description) } : restoreCollection(published, draft.payload);
    return { id: published.id, form, published, draft, stale: stale(draft, published.revision),
      changes: draft ? changedFields(shelfPayload(published, first), tidy(shelfPayload(form, first))) : [] };
  });
  return [...saved, ...[...own.values()].map((draft): Shelf => ({
    id: draft.id, form: restoreCollection(newCollection(draft.id), draft.payload), draft, changes: [], stale: stale(draft),
  }))];
}

export function editedSettings(published: SiteSettings, drafts: Draft[]): SiteText {
  const draft = drafts.find(item => item.entity === "site_settings");
  const form = draft ? restoreSettings(published, draft.payload) : published;
  return { id: settingsId, form, published, draft, stale: stale(draft, published.revision ?? 1),
    changes: draft ? changedFields(settingsPayload(published), settingsPayload(form)) : [] };
}

/** The nine spots of a shelf with drafts and your new order in place. Shows that already live there come first. */
export function shelfLayout(shows: Show[], shelfId: string, order?: Orders[string]): Layout {
  const here = shows.filter(show => show.form.collectionId === shelfId);
  const resident = (show: Show) => show.published?.collectionId === shelfId;
  const taken = new Set(here.filter(resident).map(show => show.form.sortOrder));
  const { slots, overflow } = boardPositions(here.map(show => ({
    id: show.id, show, sortOrder: !resident(show) && taken.has(show.form.sortOrder) ? 9 : show.form.sortOrder,
  })), order);
  return { slots: slots.map(slot => slot?.show), overflow: overflow.map(item => item.show) };
}
export const spotIds = (layout: Layout) => layout.slots.map(show => show?.id ?? null);

/** Published shows on this shelf that your new order moves. */
export function movedShows(layout: Layout, shelfId: string) {
  return layout.slots.filter((show, spot): show is Show => show?.published?.collectionId === shelfId && show.published.sortOrder !== spot);
}

export function showProblem(show: Show, shelves: Shelf[], layouts: Record<string, Layout>): Problem | undefined {
  const { form } = show;
  const shelf = shelves.find(item => item.id === form.collectionId)?.published;
  if (show.stale) return { field: "stale", label: "Review", hint: "The published version changed after this draft was saved." };
  if (!form.title.trim()) return { field: "title", label: "Add a title", hint: "It needs a title." };
  if (!form.cardImageUrl.trim()) return { field: "artwork", label: "Choose artwork", hint: "It needs artwork." };
  if (!slugPattern.test(form.slug)) return { field: "slug", label: "Fix the web address", hint: "Its web address can only have lowercase letters, numbers and hyphens." };
  if (!shelf) return { field: "shelf", label: "Choose a shelf", hint: "It needs a shelf." };
  if (form.isPublished && !shelf.isPublished) return { field: "shelf", label: "Choose a shelf", hint: `Visitors can’t see ${label(shelf)}. Choose another shelf, or show that one in Collections.` };
  if (layouts[shelf.id]?.overflow.includes(show)) return { field: "shelf", label: "Choose a shelf", hint: `${label(shelf)} is full.` };
}
export function shelfProblem(shelf: Shelf, shelves: Shelf[]): Problem | undefined {
  const { form } = shelf;
  if (shelf.stale) return { field: "stale", label: "Review", hint: "The published version changed after this draft was saved." };
  if (shelf.published && isHome(shelf.published)) return;
  if (!form.title.trim()) return { field: "title", label: "Add a title", hint: "It needs a title." };
  if (!slugPattern.test(form.slug)) return { field: "slug", label: "Fix the web address", hint: "Its web address can only have lowercase letters, numbers and hyphens." };
  if (form.slug === "favorites") return { field: "slug", label: "Fix the web address", hint: "That web address belongs to the homepage." };
  const others = shelves.filter(item => !(item.published && isHome(item.published))).map(item => item.published ?? item.form);
  if (!positionIsAvailable(others, form.sortOrder, shelf.id)) return { field: "shelf", label: "Choose a spot", hint: "Its spot in the menu is taken." };
}

const names = (shows: Show[]) => shows.length === 2
  ? `${shows[0].form.title} and ${shows[1].form.title} trade places` : shows.length === 1 ? `${shows[0].form.title} moves` : `${shows.length} shows move`;
const oldLinks = (before: string | undefined, after: string) =>
  before && before !== after ? `Links to the old address, “${before}”, will stop working.` : undefined;

/** Everything that differs from what visitors see. */
export function listChanges(shows: Show[], shelves: Shelf[], site: SiteText, layouts: Record<string, Layout>, orders: Orders): Change[] {
  const shelfName = (id: string) => { const shelf = shelves.find(item => item.id === id); return shelf ? label(shelf.form) : "a new shelf"; };
  const changes: Change[] = [];
  for (const show of shows) {
    const { draft, published, form } = show;
    if (!draft || (published && !show.changes.length)) continue;
    const moved = published && published.collectionId !== form.collectionId;
    const details = show.changes.map(name => name === "Placement" && moved ? "Moves to " + shelfName(form.collectionId)
      : name === "Visibility" ? (form.isPublished ? "Shown to visitors" : "Hidden from visitors") : name);
    changes.push({ kind: "show", key: draft.key, id: show.id, show, title: form.title || "Untitled show", updated: draft.updated,
      detail: published ? details.join(", ") : "New on " + shelfName(form.collectionId),
      warning: published?.isPublished ? oldLinks(published.slug, form.slug) : undefined, problem: showProblem(show, shelves, layouts) });
  }
  for (const [id, layout] of Object.entries(layouts)) {
    const moved = orders[id] ? movedShows(layout, id) : [];
    if (moved.length) changes.push({ kind: "order", key: orderKey(id), id, title: shelfName(id) + " order", detail: names(moved) });
  }
  for (const shelf of shelves) {
    const { draft, published, form } = shelf;
    if (!draft || (published && !shelf.changes.length)) continue;
    changes.push({ kind: "collection", key: draft.key, id: shelf.id, title: form.title || "Untitled collection", updated: draft.updated,
      detail: !published ? (form.isPublished ? "New collection" : "New collection, hidden for now")
        : shelf.changes.map(name => name === "Visibility" ? (form.isPublished ? "Shown to visitors" : "Hidden from visitors") : name === "Description" ? "Introduction" : name).join(", "),
      warning: published?.isPublished ? oldLinks(published.slug, form.slug) : undefined, problem: shelfProblem(shelf, shelves) });
  }
  if (site.draft && site.changes.length) changes.push({ kind: "site", key: draftKey("site_settings", settingsId), id: settingsId, title: "Site text",
    detail: site.changes.join(", "), updated: site.draft.updated,
    problem: site.stale ? { field: "stale", label: "Review", hint: "The published version changed after this draft was saved." }
      : !site.form.homeTitle.trim() || !site.form.aboutTitle.trim()
        ? { field: "title", label: "Add a title", hint: "The homepage and the About page both need a title." } : undefined });
  return changes;
}
