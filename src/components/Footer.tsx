import { animePickerUrl } from "../lib/publicNavigation";
import { useContent } from "../content/ContentProvider";

const links = [
  { url: "/resume", label: "Résumé" },
  {
    "url": "https://github.com/yahalloe/3x3-reactV2",
    "label": "GitHub"
  },
  {
    "url": "https://myanimelist.net/profile/yahalloe",
    "label": "MyAnimeList"
  },
  {
    "url": animePickerUrl,
    "label": "Anime Picker"
  }
];

export function Footer() {
  const { settings } = useContent();
  return (
    <footer className="archive-footer">
      <span>{settings.footerText}</span>
      <nav aria-label="Footer navigation">
        {links.map(({ url, label }) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>
        ))}
      </nav>
    </footer>
  );
}
