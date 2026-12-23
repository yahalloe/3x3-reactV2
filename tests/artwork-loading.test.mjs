import sharp from 'sharp';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('public grid has no provider lookup or image-comparison dependency', () => {
  const grid = readFileSync(new URL("../src/components/FeedCover.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(grid, /useJikanAnime|useArtworkSource|getJikan|artworkGallery/);
  assert.match(grid, /SavedArtwork/);
});

test('detail images do not wait for optional synopsis requests', () => {
  const page = readFileSync(new URL('../src/components/AnimePage.tsx', import.meta.url), 'utf8');
  const artwork = page.match(/<SavedArtwork className="entry-image"[^>]+\/>/)[0];
  assert.doesNotMatch(artwork, /jikan|ready=/);
});


test('responsive posters cover every published show and keep the image budget', async () => {
  const {preferredCover} = await import('../src/lib/covers.ts');
  const read = path => readFileSync(new URL('../'+path,import.meta.url));
  const catalog = JSON.parse(read('scripts/published.json'));
  const manifest = JSON.parse(read('src/lib/posters.json'));
  const totals = {};
  for (const show of catalog) {
    const poster = manifest[preferredCover(show.slug, show.cardImageUrl, show.artworkLocked) || show.cardImageUrl];
    assert.ok(poster, show.slug);
    assert.ok(poster.widths.length >= 2);
    for (const width of poster.widths) {
      const bytes = read('public' + poster.base + '-' + width + '.webp');
      assert.equal(bytes.toString('ascii',8,12), 'WEBP');
      if (width === poster.widths.at(-1)) {
        const metadata = await sharp(bytes).metadata();
        assert.equal(metadata.height, poster.height);
        assert.equal(metadata.width, width);
        totals[show.collectionSlug] = (totals[show.collectionSlug] || 0) + bytes.length;
      }
    }
  }
  for (const total of Object.values(totals)) assert.ok(total < 2_000_000);
});
