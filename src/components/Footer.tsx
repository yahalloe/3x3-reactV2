import { useContent } from "../content/ContentProvider";

import { archiveLinks } from "../content/archiveLinks";

export function Footer() {
  const { settings } = useContent();
  return (
    <footer className="archive-footer">
      <span>{settings.footerText.replace(/^yahalloe? © 2023[–-]\d{4}$/i, "Yahallo © 2023–" + new Date().getFullYear())}</span>
      <nav aria-label="Footer navigation">
        <a href="/collections">Collections</a> <a href="/history">3×3 history</a>
        {archiveLinks.filter(({ url }) => url !== "/resume").map(({ url, label }) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>
        ))}
      </nav>
    </footer>
  );
}
