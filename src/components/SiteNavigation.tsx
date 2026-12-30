import { Link, NavLink } from "react-router-dom";
import { useState, useLayoutEffect, useSyncExternalStore } from "react";
import { Icon } from "./ArchiveIcon";
import { useEnhanced } from "../lib/useEnhanced";

const darkDevice = "(prefers-color-scheme: dark)";
function watchDevice(changed: () => void) {
  const query = matchMedia(darkDevice);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

export function SiteNavigation({studio=false} = {}) {
  const [stored, set] = useState(() => {
    if (import.meta.env.SSR) return null;
    try {
      return localStorage.getItem("archive.theme");
    } catch {
      return null;
    }
  });
  // Follow the device until the visitor picks a theme.
  const device = useSyncExternalStore(watchDevice, () => matchMedia(darkDevice).matches, () => false);
  const enhanced = useEnhanced();
  const dark = enhanced && (stored ? stored === "dark" : device);
  useLayoutEffect(() => {
    // index.html already set the theme. Leave it alone until hydration catches up.
    if (!enhanced) return;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? "#191a23" : "#fffcf7";
  }, [enhanced, dark]);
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
              set(dark ? "light" : "dark");
              try {
                localStorage.setItem("archive.theme", dark ? "light" : "dark");
              } catch {
                /* session only */
              }
            }}
          >
            <Icon name="moon" />
            <Icon name="sun" />
          </button>
        </nav>
      </div>
    </header>
  );
}
