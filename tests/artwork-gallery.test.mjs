import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artworkGallery } from '../src/lib/artworkGallery.ts';

const signal = new AbortController().signal;
const anilist = (...media) => Response.json({ data: { Page: { media } } });
const hyouka = { idMal: 12189, title: { romaji: 'Hyouka' }, coverImage: { extraLarge: 'anilist.jpg' }, bannerImage: 'anilist-banner.jpg' };
const kitsuShow = { id: '123', type: 'anime', attributes: { posterImage: { original: 'kitsu.jpg', large: 'small.jpg' }, coverImage: { original: 'kitsu-banner.jpg' } } };
const answers = {
  'graphql.anilist.co': () => anilist(hyouka),
  'kitsu.app': () => Response.json({ data: [{ type: 'mappings' }], included: [kitsuShow] }),
  'api.tenrai.org': () => Response.json({ data: [{ jpg: { large_image_url: 'mal-1.jpg' } }, { jpg: { large_image_url: 'mal-1.jpg' } }, { jpg: {} }, { jpg: { large_image_url: 'mal-2.jpg' } }] }),
};
const down = () => { throw new TypeError('Offline'); };

/** Answers each service from `answers`, replaced by `changes`, and returns the requests made. */
function services(t, changes = {}) {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (address, init) => {
    const url = new URL(address);
    requests.push({ url, body: init.body && JSON.parse(init.body) });
    const answer = { ...answers, ...changes }[url.hostname];
    assert.ok(answer, `unexpected request to ${url.hostname}`);
    return answer(url);
  });
  return requests;
}
const urls = (result) => result.images.map((image) => image.url);

test('combines every service by MyAnimeList ID, posters first and without repeats', async (t) => {
  const requests = services(t);
  const result = await artworkGallery('hyouka', 'Any title', signal);
  assert.deepEqual(result, { partial: false, images: [
    { url: 'kitsu.jpg', label: 'Kitsu · poster' },
    { url: 'anilist.jpg', label: 'AniList · poster' },
    { url: 'mal-1.jpg', label: 'MyAnimeList · poster' },
    { url: 'mal-2.jpg', label: 'MyAnimeList · poster' },
    { url: 'kitsu-banner.jpg', label: 'Kitsu · banner' },
    { url: 'anilist-banner.jpg', label: 'AniList · banner' },
  ] });
  const to = (host) => requests.find(({ url }) => url.hostname === host);
  assert.deepEqual(to('graphql.anilist.co').body.variables, { id: 12189 });
  assert.equal(to('kitsu.app').url.searchParams.get('filter[externalId]'), '12189');
  assert.equal(to('api.tenrai.org').url.pathname, '/v1/anime/12189/pictures');
});

test('keeps the other results when a service is down', async (t) => {
  for (const [host, missing] of [['api.tenrai.org', 'mal-1.jpg'], ['graphql.anilist.co', 'anilist.jpg'], ['kitsu.app', 'kitsu.jpg']]) {
    await t.test(host, async (t) => {
      services(t, { [host]: down });
      const result = await artworkGallery('mal-12189', 'Hyouka', signal);
      assert.equal(result.partial, true);
      assert.ok(result.images.length >= 4);
      assert.ok(!urls(result).includes(missing));
    });
  }
});

test('a service that does not know the show is not reported as down', async (t) => {
  const missing = () => new Response(null, { status: 404 });
  services(t, { 'api.tenrai.org': missing });
  assert.equal((await artworkGallery('hyouka', 'Hyouka', signal)).partial, false);
  t.mock.restoreAll();
  services(t, { 'api.tenrai.org': missing, 'graphql.anilist.co': () => anilist(), 'kitsu.app': () => Response.json({ data: [] }) });
  assert.deepEqual(await artworkGallery('hyouka', 'Hyouka', signal), { images: [], partial: false });
});

test('fails when no service answers', async (t) => {
  services(t, { 'api.tenrai.org': down, 'graphql.anilist.co': down, 'kitsu.app': () => new Response(null, { status: 503 }) });
  await assert.rejects(artworkGallery('hyouka', 'Hyouka', signal), /unavailable/);
});

test('a show without an ID uses an exact title or alias, never a sequel', async (t) => {
  const sequel = { idMal: 2, title: { english: 'New Show Season 2' }, coverImage: { extraLarge: 'sequel.jpg' } };
  let requests = services(t, { 'graphql.anilist.co': () => anilist(sequel, { ...hyouka, idMal: 3, synonyms: ['New Show!'] }) });
  assert.ok(urls(await artworkGallery('new-show', 'New show', signal)).includes('anilist.jpg'));
  assert.deepEqual(requests[0].body.variables, { title: 'New show' });
  assert.ok(requests.some(({ url }) => url.pathname === '/v1/anime/3/pictures'));
  t.mock.restoreAll();
  requests = services(t, { 'graphql.anilist.co': () => anilist(sequel) });
  assert.deepEqual(await artworkGallery('new-show', 'New show', signal), { images: [], partial: false });
  assert.equal(requests.length, 1);
});

test('a show known only to Kitsu is looked up there by its own ID', async (t) => {
  const requests = services(t, { 'kitsu.app': () => Response.json({ data: kitsuShow }) });
  assert.deepEqual(urls(await artworkGallery('kitsu-123', 'Hyouka', signal)), ['kitsu.jpg', 'kitsu-banner.jpg']);
  assert.deepEqual(requests.map(({ url }) => url.pathname), ['/api/edge/anime/123']);
});

test('a cancelled lookup is not returned as an empty gallery', async (t) => {
  const requests = services(t);
  await assert.rejects(artworkGallery('hyouka', 'Hyouka', AbortSignal.abort()), { name: 'AbortError' });
  assert.equal(requests.length, 0);
  t.mock.restoreAll();
  const controller = new AbortController();
  services(t, { 'kitsu.app': () => { controller.abort(); return down(); } });
  await assert.rejects(artworkGallery('hyouka', 'Hyouka', controller.signal), { name: 'AbortError' });
});
