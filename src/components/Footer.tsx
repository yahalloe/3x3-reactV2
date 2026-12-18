import { useContent } from "../content/ContentProvider";

import { archiveLinks } from "../content/archiveLinks";

export function Footer() {
  const { settings } = useContent();
  return (
    <footer className="archive-footer">
      <span>{settings.footerText}</span>
      <nav aria-label="Footer navigation">
        {archiveLinks.filter(({ url }) => url !== "/resume").map(({ url, label }) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>
        ))}
        <a href="/admin">Editor</a>
      </nav>
    </footer>
  );
}
