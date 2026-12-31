import type { JikanSearchResult } from "./jikan.ts";
import { searchKitsuAnime } from "./kitsu.ts";

interface Media {
  idMal: number | null;
  title: { english?: string; romaji?: string; native?: string };
  coverImage?: { extraLarge?: string };
  description?: string;
  format?: string;
  seasonYear?: number;
}

const query = `query Search($term: String!) {
  Page(perPage: 15) {
    media(search: $term, type: ANIME, isAdult: false, sort: SEARCH_MATCH) {
      idMal title { english romaji native } coverImage { extraLarge }
      description(asHtml: false) format seasonYear
    }
  }
}`;
const cache = new Map<string, { expires: number; items: JikanSearchResult[] }>();

export async function searchCatalog(value: string, signal: AbortSignal): Promise<JikanSearchResult[]> {
  signal.throwIfAborted();
  const term = value.trim().replace(/\s+/g, " ");
  if (term.length < 2) return [];
  const key = term.toLowerCase();
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.items;

  try {
    const response = await fetch("https://graphql.anilist.co", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { term } }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    });
    if (!response.ok) throw new Error("Catalog unavailable");
    const media: Media[] = (await response.json()).data.Page.media;
    signal.throwIfAborted();
    const items: JikanSearchResult[] = [];
    for (const show of media) {
      const title = show.title?.english || show.title?.romaji || show.title?.native;
      if (!title || !show.idMal || !Number.isSafeInteger(show.idMal) || show.idMal < 1) continue;
      items.push({
        malId: show.idMal, title, year: show.seasonYear ?? null,
        type: show.format?.replaceAll("_", " ") ?? null,
        imageUrl: show.coverImage?.extraLarge ?? null,
        synopsis: show.description?.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "")
          .replaceAll("&amp;", "&").replaceAll("&#039;", "'").replaceAll("&quot;", '"').trim() || null,
      });
    }
    if (items.length) {
      if (cache.size >= 50) cache.delete(cache.keys().next().value!);
      cache.set(key, { expires: Date.now() + 300000, items });
      return items;
    }
  } catch {
    signal.throwIfAborted();
  }

  try {
    return await searchKitsuAnime(term, AbortSignal.any([signal, AbortSignal.timeout(8500)]));
  } catch {
    signal.throwIfAborted();
    throw new Error("Catalog search is unavailable. Retry or enter details manually.");
  }
}
