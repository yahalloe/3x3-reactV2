import { Link, NavLink } from "react-router-dom";
import { useState, useLayoutEffect } from "react";
import { Icon } from "./ArchiveIcon";
import { useEnhanced } from "../lib/useEnhanced";
export function SiteNavigation({studio=false} = {}) {
  const [stored, set] = useState(() => {
    if (import.meta.env.SSR) return false;
    try {
      return localStorage.getItem("archive.theme") === "dark";
    } catch {
      return false;
    }
  });
  const dark = useEnhanced() && stored;
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [dark]);
  return (
    <header>
      <a className="skip" href="#main-content">
        Skip to content
      </a>
      <div className="wrap masthead">
        <Link className="brand" to="/" aria-label="Yahallo home">
          <img src="/yahallo.svg" alt="" width="43" height="42" />
          Yahallo
        </Link>
        <nav aria-label="Main">
          {studio ? <Link to="/">View archive</Link> : <NavLink to="/collections">All collections</NavLink>}
          {!studio && <NavLink to="/about">About</NavLink>}
          <button
            className="theme"
            aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
            onClick={() => {
              set(!dark);
              try {
                localStorage.setItem("archive.theme", dark ? "light" : "dark");
              } catch {
                /* session only */
              }
            }}
          >
            <Icon name={dark ? "sun" : "moon"} />
          </button>
        </nav>
      </div>
    </header>
  );
}
