import test from "node:test";
import assert from "node:assert/strict";
import { searchCatalog } from "../src/lib/catalogSearch.ts";
import { animeImportFields } from "../src/lib/jikan.ts";

test("catalog imports stable MAL identities and caches normalized searches", async t => {
  const signal = new AbortController().signal;
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({
    data: { Page: { media: [
      { title: { english: "Unknown" }, idMal: null },
      { title: { romaji: "A B" }, idMal: 21, description: "One<br>Two", coverImage: { extraLarge: "poster" } }
    ] } }
  }));
  assert.deepEqual(await searchCatalog(" ", signal), []);
  const items = await searchCatalog(" A   B ", signal);
  assert.equal(items.length, 1);
  assert.deepEqual(animeImportFields(items[0]), {
    slug: "mal-21", title: "A B", synopsis: "One\nTwo", cardImageUrl: "poster", detailImageUrl: "poster"
  });
  assert.equal(await searchCatalog("a b", signal), items);
  assert.equal(fetch.mock.callCount(), 1);
});

test("an AniList failure or empty answer falls back to Kitsu", async t => {
  let anilist = { errors: [{}] };
  t.mock.method(globalThis, "fetch", async url => Response.json(String(url).includes("anilist") ? anilist
    : { data: [{ id: "11", attributes: { canonicalTitle: "Example" } }] }));
  const signal = new AbortController().signal;
  assert.equal((await searchCatalog("Example", signal))[0].kitsuId, "11");
  anilist = { data: { Page: { media: [] } } };
  assert.equal((await searchCatalog("Example two", signal))[0].kitsuId, "11");
});

test("reports a failure when neither service answers", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  await assert.rejects(searchCatalog("Both down", new AbortController().signal), /Catalog search is unavailable/);
});

test("cancelled searches never start a fallback", async t => {
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    controller.abort();
    throw controller.signal.reason;
  });
  await assert.rejects(searchCatalog("Cancelled", controller.signal), { name: "AbortError" });
  assert.equal(fetch.mock.callCount(), 1);
});
