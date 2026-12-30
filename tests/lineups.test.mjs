import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compareLineups, lineups } from "../src/lib/lineups.ts";
import { covers, preferredCover, preferredPortrait } from "../src/lib/covers.ts";

const read = path => JSON.parse(readFileSync(path, "utf8"));
const lineup = (label, slugs, art = "") => ({ label, shows: slugs.map(slug => ({ slug, title: slug, image: "/" + slug + art })) });
const start = lineup("Start", ["a", "b"], "-old");
const year = lineup("2026", ["a", "b"]);

test("a saved year stays hidden until today looks different", () => {
  const labels = today => lineups([start, year], today).map(({ label }) => label);
  assert.deepEqual(labels(lineup("Today", ["a", "b"])), ["Start", "Today"]);
  assert.deepEqual(labels(lineup("Today", ["a", "c"])), ["Start", "2026", "Today"]);
  assert.deepEqual(labels(lineup("Today", ["b", "a"])), ["Start", "2026", "Today"]);
  assert.deepEqual(labels(lineup("Today", ["a", "b"], "-new")), ["Start", "2026", "Today"]);
});

test("past lineups compare with today, and today with the one before", () => {
  const all = lineups([start, year], lineup("Today", ["a", "c"]));
  const past = compareLineups(all, "2026");
  assert.deepEqual([...past.changed], ["b"]);
  assert.match(past.summary, /no longer in today/);
  const today = compareLineups(all, "Today");
  assert.deepEqual([...today.changed], ["c"]);
  assert.equal(today.summary, "Highlighted picks are new since 2026.");
  assert.match(compareLineups([start, year], "Start").summary, /Same picks/);
  assert.equal(compareLineups(all, "missing").shown, start);
});

test("every saved year has nine shows with prepared artwork", () => {
  const posters = read("src/lib/posters.json");
  for (const { label, shows } of read("scripts/history.json")) {
    assert.equal(new Set(shows.map(({ slug }) => slug)).size, 9, label);
    for (const { slug, image } of shows) assert.ok(posters[image], slug);
  }
});

test("covers saved by Studio before they were replaced use the current artwork", () => {
  for (const [slug, old] of [["frieren", "/anime/frieren-woodland.jpg"], ["monogatari", "/anime/monogatari-sky.jpg"], ["hunter-x-hunter", "/anime/hunter-team.png"]]) {
    assert.equal(preferredCover(slug, old), covers[slug]);
    assert.ok(preferredPortrait(slug, old));
    assert.equal(preferredCover(slug, old, true), undefined, "a locked choice wins");
  }
});
