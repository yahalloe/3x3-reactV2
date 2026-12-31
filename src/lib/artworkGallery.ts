import { knownMalId } from "./jikan.ts";

export interface ArtworkChoice { url: string; label: string }

type Id = number | null | undefined;
type Link = string | null | undefined;
interface Artwork { name: string; posters: Link[]; banner?: Link }

interface AniListAnime {
  idMal: number | null;
  title: { english?: string | null; romaji?: string | null; native?: string | null };
  synonyms?: string[];
  coverImage?: { extraLarge?: string | null } | null;
  bannerImage?: string | null;
}
interface KitsuImage { original?: string; large?: string }
interface KitsuAnime {
  type: string;
  attributes?: { posterImage?: KitsuImage | null; coverImage?: KitsuImage | null };
}

const anilistQuery = `query Artwork($id: Int, $title: String) {
  Page(perPage: 10) {
    media(idMal: $id, search: $title, type: ANIME) {
      idMal title { english romaji native } synonyms coverImage { extraLarge } bannerImage
    }
  }
}`;

/** Loads JSON. A service that doesn't know the show answers null instead of failing. */
async function load<T>(url: string, signal: AbortSignal, init?: RequestInit): Promise<T | null> {
  const response = await fetch(url, { ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Artwork lookup failed (${response.status})`);
  return await response.json() as T;
}

const normalize = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

async function findOnAniList(malId: Id, title: string, signal: AbortSignal) {
  const body = await load<{ data: { Page: { media: AniListAnime[] } } }>("https://graphql.anilist.co", signal, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: anilistQuery, variables: malId ? { id: malId } : { title } }),
  });
  // Without an ID, only an exact title counts, so a sequel or remake is never substituted.
  return body?.data.Page.media.find((show) => malId ? show.idMal === malId :
    [...Object.values(show.title), ...(show.synonyms ?? [])].some((name) => name && normalize(name) === normalize(title)));
}

async function fromKitsu(kitsuId: string | undefined, malId: Id, signal: AbortSignal): Promise<Artwork> {
  const api = "https://kitsu.app/api/edge";
  const fields = "fields[anime]=posterImage,coverImage";
  let show: KitsuAnime | undefined;
  if (kitsuId) {
    show = (await load<{ data?: KitsuAnime }>(`${api}/anime/${kitsuId}?${fields}`, signal))?.data;
  } else if (malId) {
    const match = await load<{ included?: KitsuAnime[] }>(
      `${api}/mappings?filter[externalSite]=myanimelist/anime&filter[externalId]=${malId}&include=item&${fields}`, signal);
    show = match?.included?.find((item) => item.type === "anime");
  }
  const { posterImage, coverImage } = show?.attributes ?? {};
  return { name: "Kitsu", posters: [posterImage?.original || posterImage?.large], banner: coverImage?.original || coverImage?.large };
}

/** Tenrai serves MyAnimeList's pictures in the same format as Jikan, which closed in October 2026. */
async function fromMyAnimeList(malId: Id, signal: AbortSignal): Promise<Artwork> {
  const body = malId ? await load<{ data?: { jpg?: { large_image_url?: string | null } }[] }>(
    `https://api.tenrai.org/v1/anime/${malId}/pictures`, signal) : null;
  return { name: "MyAnimeList", posters: (body?.data ?? []).map((picture) => picture.jpg?.large_image_url) };
}

/** Artwork choices for one show. `partial` means a service didn't answer. Throws if that leaves nothing to show. */
export async function artworkGallery(slug: string, title: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const kitsuId = /^kitsu-(\d+)$/.exec(slug)?.[1];
  const knownId = knownMalId(slug);
  const show = kitsuId ? Promise.resolve(undefined) : findOnAniList(knownId, title, signal);
  const malId = knownId ? Promise.resolve(knownId) : show.then((match) => match?.idMal);
  // The services with the largest posters come first.
  const results = await Promise.allSettled([
    malId.then((id) => fromKitsu(kitsuId, id, signal)),
    show.then((match): Artwork => ({ name: "AniList", posters: [match?.coverImage?.extraLarge], banner: match?.bannerImage })),
    malId.then((id) => fromMyAnimeList(id, signal)),
  ]);
  signal.throwIfAborted();
  const found = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  const labels = new Map<string, string>();
  const add = (url: Link, label: string) => { if (url && !labels.has(url)) labels.set(url, label); };
  for (const { name, posters } of found) for (const url of posters) add(url, `${name} · poster`);
  for (const { name, banner } of found) add(banner, `${name} · banner`);
  const partial = found.length < results.length;
  if (partial && !labels.size) throw new Error("Artwork services are unavailable.");
  return { images: [...labels].map(([url, label]): ArtworkChoice => ({ url, label })), partial };
}
