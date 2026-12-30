import { test } from "node:test";
import assert from "node:assert/strict";
import { cardExcerpt } from "../src/lib/archiveLabels.ts";

test("card excerpts keep prose and omit spoilers and soundtrack metadata", () => {
  const text = "  Spoiler: secret\n> **A favorite**\n- With *great* music.\nSpotify: track\nFavorite character: A";
  assert.equal(cardExcerpt(text), "A favorite With great music.");
  assert.equal(cardExcerpt("Spoiler: hidden"), "");
  assert.equal(cardExcerpt(null), "");
});

test("card excerpts leave out web addresses", () => {
  assert.equal(cardExcerpt("Really good website (https://example.com/a_b/), animation and characters."),
    "Really good website, animation and characters.");
  assert.equal(cardExcerpt("See https://example.com/page for more"), "See for more");
});
