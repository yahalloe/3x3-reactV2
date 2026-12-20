import { useEnhanced } from "../lib/useEnhanced";
import { responsivePoster } from "../lib/responsive";
import { archiveLinks } from "../content/archiveLinks";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useContent } from "../content/ContentProvider";
import { collectionPath } from "../lib/publicNavigation";

export function SiteNavigation() {
  const { pathname, search } = useLocation();
  const { settings, collections, getAnime, getAnimeForCollection } = useContent();
  const enhanced = useEnhanced();
  const [storedLight, setLight] = useState(() => {
    if (import.meta.env.SSR) return false;
    try { return localStorage.getItem("archive.theme") === "light"; } catch { return false; }
  });
  const light = enhanced && storedLight;
  useEffect(() => {
    const enabled = light && !pathname.startsWith("/admin");
    document.documentElement.classList.toggle("archive-light", enabled);
    return () => document.documentElement.classList.remove("archive-light");
  }, [light, pathname]);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => { setOpen(false); }, [pathname, search]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  if (pathname.startsWith("/admin")) return null;
  const animeCollection = pathname.startsWith("/anime/") ? getAnime(pathname.split("/")[2])?.collectionSlug : undefined;
  const shelves = collections.filter(item => item.isPublished && !item.deletedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const requested = new URLSearchParams(search).get("shelf") || "favorites";
  const selected = pathname === "/"
    ? (shelves.find(item => item.slug === requested) ?? shelves[0])?.slug
    : animeCollection ?? shelves.find(item => pathname === collectionPath(item.slug) || pathname === "/collection/" + item.slug)?.slug;
  return <header className="site-navigation">
    <a href="#main-content" className="skip-link">Skip to content</a>
    <div className="site-navigation-inner">
      <Link to="/" aria-label="Yahallo’s anime archive home" className="site-brand"><span>Yahallo</span></Link>
      <nav aria-label="Main navigation" className="site-nav-links">
        <div ref={root} className="collection-disclosure" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false); }} onKeyDown={event => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } }}>
          {!enhanced && <Link className="site-nav-link" to="/collections">Collections</Link>}
          {enhanced && <button ref={trigger} type="button" className="site-nav-link" aria-expanded={open} aria-controls={panelId} data-active={selected || pathname === "/collections" || undefined} onClick={() => setOpen(!open)}>Collections <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.5" /></svg></button>}
          <div id={panelId} hidden={!open} className="collection-dropdown">
            <p className="section-label">{settings.archiveLabel}</p>
            {open && shelves.map(item => {
              const shows = getAnimeForCollection(item.slug);
              const cover = item.coverImageUrl || shows[0]?.cardImageUrl;
              return <Link key={item.id} to={collectionPath(item.slug)} aria-current={selected === item.slug ? "page" : undefined} onClick={() => setOpen(false)}>
                <span className="shelf-thumbnail" aria-hidden="true">
                  {cover && <img src={responsivePoster(cover)?.src ?? cover} srcSet={responsivePoster(cover)?.srcSet} sizes="46px" alt="" onError={event => {event.currentTarget.hidden = true;}} />}
                </span>
                <span className="shelf-label">{item.title}<small>{shows.length} {shows.length === 1 ? "show" : "shows"}</small></span>
                {selected === item.slug && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m4 12 5 5L20 6"/></svg>}
              </Link>;
            })}
            <Link to="/collections" aria-current={pathname === "/collections" ? "page" : undefined} className="all-collections-link" onClick={() => setOpen(false)}>All collections<span aria-hidden="true">→</span></Link>
            <Link to="/history" className="all-collections-link" onClick={()=>setOpen(false)}>3×3 history<span aria-hidden="true">→</span></Link>
            <button type="button" className="theme-switch" aria-pressed={light} onClick={()=>{
              setLight(!light);
              try { localStorage.setItem("archive.theme",light?"dark":"light"); } catch { /* Session only. */ }
            }}>Light theme <span aria-hidden="true">{light?"On":"Off"}</span></button>
            <div className="mobile-links">
              {archiveLinks.map(({url, label}) => <a key={url} href={url}>{label}</a>)}
            </div>
          </div>
        </div>
        <Link to="/about" aria-current={pathname === "/about" ? "page" : undefined} className="site-nav-link">About</Link>
      </nav>
    </div>
  </header>;
}
