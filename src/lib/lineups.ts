export type Lineup = { label: string; shows: { slug: string; title: string; image: string }[] };

const sameShows = (a: Lineup, b: Lineup) =>
  a.shows.length === b.shows.length && a.shows.every((show, i) => show.slug === b.shows[i].slug);
const same = (a: Lineup, b: Lineup) =>
  sameShows(a, b) && a.shows.every((show, i) => show.image === b.shows[i].image);

/** Past lineups, oldest first, then today. The latest saved year appears once today looks different. */
export function lineups(past: Lineup[], today: Lineup) {
  const latest = past.at(-1);
  return [...(latest && same(latest, today) ? past.slice(0, -1) : past), today];
}

/** Compare a past lineup with today, and today with the lineup before it. */
export function compareLineups(all: Lineup[], selected: string) {
  const shown = all.find(({ label }) => label === selected) ?? all[0];
  const today = all[all.length - 1];
  const other = shown === today ? all[all.length - 2] ?? today : today;
  const known = new Set(other.shows.map(({ slug }) => slug));
  const changed = new Set(shown.shows.map(({ slug }) => slug).filter((slug) => !known.has(slug)));
  const summary = sameShows(shown, other)
    ? `Same ${shown.shows.length === 9 ? "nine " : ""}picks, same positions. Switch dates to compare the artwork.`
    : shown === today
      ? changed.size ? `Highlighted picks are new since ${other.label}.` : `No new picks since ${other.label}.`
      : changed.size ? "Highlighted picks are no longer in today’s 3×3." : "Every pick is still in today’s 3×3.";
  return { shown, changed, summary };
}
