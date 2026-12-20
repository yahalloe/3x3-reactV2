import catalog from "../../scripts/published.json";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import original from "../../scripts/original-art.json";
import local from "../lib/local-art.json";
import { configured as isSupabaseConfigured, readArchive } from "../lib/archiveData";
import shelves from "../../scripts/shelves.json";
import { readSnapshot, saveSnapshot } from "../lib/contentCache";
import { canonicalSlug } from "../lib/publicNavigation";

export type StreamingProvider = "netflix" | "crunchyroll";

export interface Collection {
  revision?: number;
  deletedAt?: string | null;
  id: string;
  slug: string;
  title: string;
  eyebrow: string;
  description: string;
  coverImageUrl: string;
  sortOrder: number;
  isPublished: boolean;
}

export interface Anime {
  revision?: number;
  deletedAt?: string | null;
  artworkLocked?: boolean;
  focalX?: number;
  focalY?: number;
  id: string;
  collectionId: string;
  collectionSlug: string;
  slug: string;
  title: string;
  cardImageUrl: string;
  detailImageUrl: string;
  synopsis: string;
  editorNote: ReactNode;
  streamingProviders: StreamingProvider[];
  sortOrder: number;
  isPublished: boolean;
}

export interface SiteSettings {
  revision?: number;
  homeTitle: string;
  archiveLabel: string;
  aboutTitle: string;
  aboutBody: string;
  footerText: string;
}

const fallbackSettings: SiteSettings = {
  homeTitle: "Yahallo’s 3×3",
  archiveLabel: "A personal anime archive · est. 2023",
  aboutTitle: "About me",
  aboutBody: "Hello, I am Yahallo. I am a huge anime fan and I have been watching anime for around 5 years now. I have watched over 400 or so anime series and movies. I created this site to share my top nine favorite anime series of all time. I hope you enjoy my selections and find some new favorites to watch!",
  footerText: "Yahallo © 2023–2026",
};

const fallbackCollections: Collection[] = shelves.map(row => ({...row,id:row.slug,isPublished:true}));

const localAnime = new Map([...Object.entries(local), ...original.map(({slug,image})=>[slug,image] as const)]);

// The public snapshot keeps the offline catalog in sync with the generated posters.
const fallbackAnime: Anime[] = catalog.map(row => ({
  ...row, collectionId:row.collectionSlug, isPublished:true,
  streamingProviders:row.streamingProviders.filter((name): name is StreamingProvider => name==="netflix" || name==="crunchyroll"),
}));

export const getLocalArtwork = (slug: string) => localAnime.get(canonicalSlug(slug));

type ContentContextValue = {
  settings: SiteSettings;
  collections: Collection[];
  anime: Anime[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  getCollection: (slug: string) => Collection | undefined;
  getAnime: (slug: string) => Anime | undefined;
  getAnimeForCollection: (slug: string) => Anime[];
};

const ContentContext = createContext<ContentContextValue | null>(null);

const mapCollection = (row: Record<string, unknown>): Collection => ({
  revision: Number(row.revision ?? 1), deletedAt: row.deleted_at as string | null,
  id: String(row.id), slug: String(row.slug), title: String(row.title), eyebrow: String(row.eyebrow),
  description: String(row.description), coverImageUrl: String(row.cover_image_url), sortOrder: Number(row.sort_order), isPublished: Boolean(row.is_published),
});

const mapAnime = (row: Record<string, unknown>, collectionSlug: string): Anime => ({
  revision: Number(row.revision ?? 1), deletedAt: row.deleted_at as string | null,
  artworkLocked: row.artwork_locked === true, focalX: Number(row.focal_x ?? 50), focalY: Number(row.focal_y ?? 50),
  id: String(row.id), collectionId: String(row.collection_id), collectionSlug, slug: String(row.slug), title: String(row.title),
  cardImageUrl: String(row.card_image_url ?? ""), detailImageUrl: String(row.detail_image_url ?? ""), synopsis: String(row.synopsis ?? ""),
  editorNote: String(row.editor_note), streamingProviders: (row.streaming_providers as StreamingProvider[] | null) ?? [],
  sortOrder: Number(row.sort_order), isPublished: Boolean(row.is_published),
});

export function ContentProvider({ children }: { children: ReactNode }) {
  const [snapshot] = useState(() => import.meta.env.SSR ? null : readSnapshot());
  const requestId = useRef(0);
  const hasRemote = useRef(false);
  const [settings, setSettings] = useState(fallbackSettings);
  const [collections, setCollections] = useState(fallbackCollections);
  const [anime, setAnime] = useState<Anime[]>(fallbackAnime);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) { setLoading(false); return; }
    setLoading(true);
    const current = ++requestId.current;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
    const [settingsResult, collectionsResult, animeResult] = await readArchive(controller.signal);
    if (current !== requestId.current) return;
    const firstError = settingsResult.error ?? collectionsResult.error ?? animeResult.error;
    if (firstError) throw new Error(firstError.message);

    const nextCollections = (collectionsResult.data ?? []).map((row) => mapCollection(row));
    setCollections(nextCollections);
    let nextSettings = fallbackSettings;
    if (settingsResult.data) {
      const row = settingsResult.data;
      nextSettings = { revision: Number(row.revision), homeTitle: String(row.home_title), archiveLabel: String(row.archive_label), aboutTitle: String(row.about_title), aboutBody: String(row.about_body), footerText: row.footer_text === "© 2023–2026 · Made for the stories worth revisiting." ? fallbackSettings.footerText : String(row.footer_text) };
    }
    setSettings(nextSettings);
      const slugsByCollectionId = new Map(nextCollections.map((collection) => [collection.id, collection.slug]));
      const nextAnime = (animeResult.data ?? []).map((row) => mapAnime(row, slugsByCollectionId.get(row.collection_id) ?? ""));
      setAnime(nextAnime);
      saveSnapshot({ settings: nextSettings, anime: nextAnime, collections: nextCollections });
    setError(null);
    hasRemote.current = true;
    } catch (cause) {
      if (current !== requestId.current) return;
      setError(cause instanceof Error ? cause.message : "Content service unavailable");
      if (!hasRemote.current) {
        setAnime(snapshot?.anime ?? fallbackAnime);
        setCollections(snapshot?.collections ?? fallbackCollections);
        if (snapshot) setSettings(snapshot.settings);
      }
    } finally { clearTimeout(timeout); if (current === requestId.current) setLoading(false); }
  }, [snapshot]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    // Re-read published rows instead of accepting content from another tab.
    const sync = () => {
      if (document.visibilityState === "visible" && !location.pathname.startsWith("/admin")) void refresh();
    };
    const changed = (event: StorageEvent) => {
      if (event.key === "archive:published:changed") sync();
    };
    window.addEventListener("storage",changed);
    window.addEventListener("online",sync);
    document.addEventListener("visibilitychange",sync);
    return () => {
      window.removeEventListener("storage",changed);
      window.removeEventListener("online",sync);
      document.removeEventListener("visibilitychange",sync);
    };
  },[refresh]);

  const visible = (entry: Anime) => entry.isPublished && !entry.deletedAt &&
    !(entry.slug === "dunno" && entry.title === "Dunno" && entry.cardImageUrl === "/anime/question.webp");
  const value = useMemo<ContentContextValue>(() => ({
    settings, collections, anime, loading, error, refresh,
    getCollection: (slug) => collections.find((collection) => collection.slug === slug && collection.isPublished && !collection.deletedAt),
    getAnime: (slug) => anime.find((entry) => entry.slug === canonicalSlug(slug) && visible(entry) && collections.some((collection) => collection.id === entry.collectionId && collection.isPublished && !collection.deletedAt)),
    getAnimeForCollection: (slug) => anime.filter((entry) => entry.collectionSlug === slug && visible(entry) && collections.some(c => c.id === entry.collectionId && c.isPublished && !c.deletedAt)).sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
  }), [settings, collections, anime, loading, error, refresh]);

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent() {
  const context = useContext(ContentContext);
  if (!context) throw new Error("useContent must be used within ContentProvider");
  return context;
}
