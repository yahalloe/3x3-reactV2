import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { collectionPath } from "./publicNavigation";
import { pageMetadata } from "./pageMetadata";

// Keep the static head in sync after a client-side swipe, link, or restored shelf.
export function usePageMetadata() {
  const {pathname,search} = useLocation();
  useEffect(()=>{
    const shelf = pathname === "/" && new URLSearchParams(search).get("shelf");
    const page = pageMetadata(shelf ? collectionPath(shelf) : pathname);
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const schema = document.querySelector('script[type="application/ld+json"]');
    if (!page) {
      canonical?.removeAttribute("href");
      if (schema) schema.textContent="{}";
      return;
    }
    document.title=page.name;
    if (canonical) canonical.href=page.url;
    if (schema) schema.textContent=JSON.stringify(page);
    for (const meta of document.head.querySelectorAll("meta")) {
      switch (meta.name || meta.getAttribute("property")) {
        case "og:url": meta.content=page.url; break;
        case "og:title": case "twitter:title": meta.content=page.name; break;
        case "description": case "og:description": case "twitter:description": meta.content=page.description; break;
        case "og:image": case "twitter:image": meta.content=page.image; break;
      }
    }
  },[pathname,search]);
}
