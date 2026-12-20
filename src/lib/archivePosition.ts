const key = "archive.position.v1";

type Position = {
  shelf: string;
  lastAnime?: string;
  cover?: string;
  top?: number;
};

function slug(value: unknown) {
  return typeof value === "string" && value.length > 0 && value.length <= 256 ? value : undefined;
}

function read(): Position | undefined {
  if (import.meta.env?.SSR) return;
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    const shelf = slug(data?.shelf);
    if (!shelf) return;
    return {
      shelf,
      lastAnime: slug(data.lastAnime),
      cover: slug(data.cover),
      top: Number.isFinite(data.top) && data.top >= 0 ? data.top : undefined,
    };
  } catch { /* Private browsing or malformed data. */ }
}

let position = read();

export function savedPosition() {
  return position;
}

export function rememberPosition(shelf: string, changes: Partial<Omit<Position, "shelf">>) {
  const previous = position?.shelf === shelf ? position : { shelf, lastAnime: position?.lastAnime };
  position = { ...previous, ...changes };
  try { localStorage.setItem(key, JSON.stringify(position)); }
  catch { /* Continue with in-memory navigation when storage is unavailable. */ }
}

// Only restore on initial entry. In-app links to Main must still select favorites.
export function initialShelf(url: URL) {
  const shelf = position?.shelf;
  if (url.pathname !== "/" || url.search || url.hash || !shelf || shelf === "favorites") return;
  url.searchParams.set("shelf", shelf);
  return url;
}
