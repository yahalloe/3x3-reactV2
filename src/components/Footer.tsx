import { useContent } from "../content/ContentProvider";

import { archiveLinks } from "../content/archiveLinks";

export function Footer() {
  const { settings } = useContent();
  return (
    <footer className="wrap">
      <span>{settings.footerText.replace(/^yahalloe? © 2023[–-]\d{4}$/i, "Yahallo © 2023–" + new Date().getFullYear())}</span>
      <nav aria-label="Footer navigation">
        {archiveLinks.filter(({ url }) => url !== "/resume").map(({ url, label }) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>
        ))}
        <a href="/admin">Editor</a>
      </nav>
    </footer>
  );
}
