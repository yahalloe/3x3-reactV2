// Add today's favorites to the history page: node scripts/save-year.mjs [year]
import { readFile, writeFile } from "node:fs/promises";
import { preferredCover } from "../src/lib/covers.ts";

const readJson = async file => JSON.parse(await readFile(file, "utf8"));
const label = process.argv[2] ?? String(new Date().getFullYear());
const years = await readJson("scripts/history.json");
if (years.some(year => year.label === label)) throw Error(label + " is already saved");
const shows = (await readJson("scripts/published.json"))
  .filter(show => show.collectionSlug === "favorites")
  .sort((a, b) => a.sortOrder - b.sortOrder)
  .map(({ slug, title, cardImageUrl, artworkLocked }) => ({
    slug, title, image: preferredCover(slug, cardImageUrl, artworkLocked) ?? cardImageUrl,
  }));
if (shows.length !== 9) throw Error("Expected nine favorites, found " + shows.length);
await writeFile("scripts/history.json", JSON.stringify([...years, { label, shows }], null, 2) + "\n");
console.log("Saved the " + label + " 3×3.");
