import { Link, NavLink } from "react-router-dom";
import { Icon } from "./ArchiveIcon";
import { useTheme } from "../lib/useTheme";

export function SiteNavigation({studio=false} = {}) {
  const [dark, toggleTheme] = useTheme();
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
            onClick={toggleTheme}
          >
            <Icon name="moon" />
            <Icon name="sun" />
          </button>
        </nav>
      </div>
    </header>
  );
}
