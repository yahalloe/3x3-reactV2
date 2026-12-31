import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animeImportFields, knownMalId } from '../src/lib/jikan.ts';
import { searchKitsuAnime } from '../src/lib/kitsu.ts';

test('current, older and imported web addresses resolve to the same MyAnimeList ID', () => {
  assert.equal(knownMalId('made-in-abyss'), 34599);
  assert.equal(knownMalId('madeInAbyss1'), 34599);
  assert.equal(knownMalId('mal-34599'), 34599);
  assert.equal(knownMalId('kitsu-555'), undefined);
  assert.equal(knownMalId('mal-0'), undefined);
});

test('imports Your Name from Kitsu under its MyAnimeList ID', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(new URL(url).searchParams.get('filter[text]'), 'your name');
    return Response.json({
      data: [{ id: '11614', attributes: {
        canonicalTitle: 'Kimi no Na wa.', titles: { en: 'Your Name.' }, synopsis: 'Mitsuha and Taki switch bodies.',
        subtype: 'movie', startDate: '2016-08-26', posterImage: { large: 'https://media.kitsu.app/your-name.jpg' },
      }, relationships: { mappings: { data: [{ type: 'mappings', id: '895' }] } } }],
      included: [{ type: 'mappings', id: '895', attributes: { externalSite: 'myanimelist/anime', externalId: '32281' } }],
    });
  });
  const [result] = await searchKitsuAnime('your name');
  assert.equal(result.source, 'kitsu');
  assert.equal(result.year, 2016);
  assert.deepEqual(animeImportFields(result), {
    slug: 'mal-32281', title: 'Your Name.', synopsis: 'Mitsuha and Taki switch bodies.',
    cardImageUrl: 'https://media.kitsu.app/your-name.jpg', detailImageUrl: 'https://media.kitsu.app/your-name.jpg',
  });
});

test('keeps Kitsu IDs separate from MyAnimeList IDs', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    data: [{ id: '555', attributes: { canonicalTitle: 'Unmapped', synopsis: 'Saved description' } }],
  }));
  const [result] = await searchKitsuAnime('unmapped anime');
  assert.equal(result.malId, null);
  assert.equal(animeImportFields(result).slug, 'kitsu-555');
});
