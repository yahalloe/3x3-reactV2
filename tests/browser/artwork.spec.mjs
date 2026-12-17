import { test, expect } from '@playwright/test';

const collections = ['favorites', 'romcom'].map((slug, sort_order) => ({
  id: slug, slug, sort_order, is_published: true, cover_image_url: '/onigiri.svg',
  title: ['All-time favorites', 'The romcom shelf'][sort_order],
  eyebrow: '', description: 'Nine picks',
}));

// Unique URLs make browser prefetches observable independently of the DOM.
async function catalog(page) {
  const anime = collections.flatMap(({ slug: shelf }) =>
    Array.from({ length: 9 }, (_, sort_order) => {
      const slug = `${shelf}-${sort_order + 1}`;
      return {
        id: slug, slug, title: slug, collection_id: shelf, sort_order, is_published: true,
        card_image_url: `/art/${slug}.jpg`, detail_image_url: `/art/${slug}-detail.jpg`,
        editor_note: '', synopsis: '',
      };
    })
  );
  const requests = [];
  await page.route('https://**', route => route.abort());
  await page.route('**/rest/v1/**', route => {
    const table = new URL(route.request().url()).pathname.split('/').pop();
    return route.fulfill({ json: { collections, anime, site_settings: [] }[table] });
  });
  await page.route('**/art/*', route => route.fulfill({
    path: 'public/anime/hyouka.jpg', contentType: 'image/jpeg',
  }));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/art/')) requests.push(path);
  });
  return { anime, requests };
}

function active(page) {
  return page.locator('section[data-shelf][aria-hidden=false]');
}

async function decoded(img) {
  await expect(img).toHaveCSS('opacity', '1');
  await expect.poll(() => img.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true);
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test('defer distant covers, then display every cover as the reader scrolls', async ({ page }) => {
  const { requests } = await catalog(page);
  await page.goto('/');
  const images = active(page).locator('img');
  await expect(images).toHaveCount(9);
  await decoded(images.nth(1));
  await expect(images.first()).toHaveAttribute('fetchpriority', 'high');
  expect(await images.evaluateAll(list => list.map(img => img.loading)))
    .toEqual(['eager', 'eager', ...Array(7).fill('lazy')]);
  // Native lazy-loading distances vary by engine. Only enforce the far boundary.
  expect(requests).not.toContain('/art/favorites-9.jpg');
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect(image).toBeInViewport();
    await decoded(image);
  }
  expect(requests.filter(url => url.includes('favorites-')).sort())
    .toEqual(Array.from({ length: 9 }, (_, i) => `/art/favorites-${i + 1}.jpg`));
});

test('switch shelves, open a late card by keyboard, then restore it on return', async ({ page }) => {
  await catalog(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Romcom' }).click();
  await expect(page).toHaveURL(/shelf=romcom$/);
  const card = active(page).getByRole('link', { name: 'romcom-8' });
  await card.scrollIntoViewIfNeeded();
  await decoded(card.locator('img'));
  await card.press('Enter');
  await expect(page).toHaveURL(/\/anime\/romcom-8$/);
  await expect(page.locator('#main-content')).toBeFocused();
  const detail = page.locator('article[aria-hidden=false]');
  await decoded(detail.locator('img'));
  await detail.getByRole('link', { name: 'Back to collection' }).click();
  await expect(page).toHaveURL(/shelf=romcom$/);
  await expect(card).toBeInViewport({ ratio: 0.9 });
  await decoded(card.locator('img'));
});

test('resize across the 700px breakpoint without losing the active shelf', async ({ page }) => {
  await catalog(page);
  await page.goto('/?shelf=romcom');
  for (const width of [320, 700, 701, 1440, 390]) {
    await page.setViewportSize({ width, height: 812 });
    await expect(active(page)).toHaveAttribute('data-shelf', 'romcom');
    const images = active(page).locator('img');
    await expect(images.last()).toHaveAttribute('loading', width <= 700 ? 'lazy' : 'eager');
    await expect(active(page)).toBeInViewport();
    expect(await page.locator('html').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(width);
    if (width > 700) {
      await expect(active(page).locator('img[loading=eager]')).toHaveCount(9);
      for (const image of await images.all()) await decoded(image);
    }
  }
});

test('a stalled lazy cover gets its full timeout after entering view', async ({ page }) => {
  const { requests } = await catalog(page);
  await page.clock.install();
  const stalled = Promise.withResolvers();
  await page.route('**/art/favorites-9.jpg', route => stalled.resolve(route));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const img = active(page).getByRole('link', { name: 'favorites-9' }).locator('img');
  await expect(img).toHaveAttribute('src', '/art/favorites-9.jpg');
  await page.clock.fastForward(15_000);
  await expect(img).toHaveAttribute('src', '/art/favorites-9.jpg');
  await img.scrollIntoViewIfNeeded();
  await expect(img).toBeInViewport();
  const pending = await stalled.promise;
  await page.clock.fastForward(9_000);
  await expect(img).toHaveAttribute('src', '/art/favorites-9.jpg');
  await page.clock.fastForward(4_000);
  await expect(img).toHaveAttribute('src', '/art/favorites-9-detail.jpg');
  await decoded(img);
  await pending.abort();
  await page.clock.fastForward(15_000);
  await decoded(img);
  expect(requests.filter(url => url.includes('favorites-9')))
    .toEqual(['/art/favorites-9.jpg', '/art/favorites-9-detail.jpg']);
});

test('recover a 404 and stop after exhausting corrupt and duplicate sources', async ({ page }) => {
  const { anime, requests } = await catalog(page);
  anime[2].detail_image_url = anime[2].card_image_url;
  await page.route('**/art/favorites-{1,2,3}.jpg', route => route.fulfill({ status: 404 }));
  await page.route('**/art/favorites-2-detail.jpg', route =>
    route.fulfill({ contentType: 'image/jpeg', body: 'invalid' }));
  await page.goto('/');
  const cards = active(page).getByRole('link');
  await expect(cards.first().locator('img')).toHaveAttribute('src', '/art/favorites-1-detail.jpg');
  await decoded(cards.first().locator('img'));
  for (const i of [1, 2]) {
    await cards.nth(i).scrollIntoViewIfNeeded();
    await expect(cards.nth(i).getByRole('status', { name: 'Artwork unavailable' })).toBeVisible();
    await expect(cards.nth(i).locator('img')).toHaveCount(0);
  }
  expect(requests.filter(url => url.includes('favorites-3'))).toEqual(['/art/favorites-3.jpg']);
});

test('serve the smaller WebP for the default Hunter cover and respect locked artwork', async ({ page }) => {
  const { anime } = await catalog(page);
  const original = 'https://media.kitsu.app/anime/poster_images/6448/original.png';
  Object.assign(anime[0], { slug: 'hunter-x-hunter', card_image_url: original });
  await page.route(original, route => route.fulfill({ path: 'public/anime/hyouka.jpg' }));
  const response = page.waitForResponse('**/anime/hunter-team.*');
  await page.goto('/');
  const img = active(page).locator('img').first();
  await decoded(img);
  await expect(img).toHaveAttribute('src', '/anime/hunter-team.webp');
  expect((await (await response).body()).length).toBeLessThan(150_000);
  expect(await img.evaluate(el => [el.naturalWidth, el.naturalHeight])).toEqual([460, 651]);
  anime[0].artwork_locked = true;
  await page.reload();
  await expect(img).toHaveAttribute('src', original);
  await decoded(img);
});

test('a shelf touching the viewport edge cannot time out before selection', async ({ page }) => {
  const { requests } = await catalog(page);
  await page.clock.install();
  await page.route('**/art/romcom-1.jpg', () => { /* leave the original request pending */ });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await decoded(active(page).locator('img').first());
  const neighbor = page.locator('section[data-shelf=romcom] img').first();
  await expect(neighbor).not.toBeInViewport();
  await page.clock.fastForward(15_000);
  await page.getByRole('button', { name: 'Romcom' }).click();
  await expect(neighbor).toBeInViewport();
  await expect(neighbor).toHaveAttribute('src', '/art/romcom-1.jpg');
  expect(requests).not.toContain('/art/romcom-1-detail.jpg');
  await page.clock.fastForward(13_000);
  await expect(neighbor).toHaveAttribute('src', '/art/romcom-1-detail.jpg');
  await decoded(neighbor);
});

test('a saved catalog survives a failed reload and retry displays the new artwork', async ({ page }) => {
  const { anime } = await catalog(page);
  await page.goto('/');
  const first = active(page).locator('img').first();
  await decoded(first);
  await page.route('**/rest/v1/anime*', route => route.fulfill({ status: 400, json: { message: 'Unavailable' } }), { times: 1 });
  await page.reload();
  const retry = page.getByRole('button', { name: 'Retry connection' });
  await expect(retry).toBeVisible();
  await expect(first).toHaveAttribute('src', '/art/favorites-1.jpg');
  await decoded(first);
  anime[0].card_image_url = '/art/replacement.jpg';
  await retry.click();
  await expect(retry).toBeHidden();
  await expect(first).toHaveAttribute('src', '/art/replacement.jpg');
  await decoded(first);
});

test('use the bundled cover when both saved image URLs fail', async ({ page }) => {
  const { anime, requests } = await catalog(page);
  anime[0].slug = 'hyouka';
  await page.route('**/art/favorites-1*.jpg', route => route.abort());
  await page.goto('/');
  const img = active(page).locator('img').first();
  await expect(img).toHaveAttribute('src', /^\/assets\/hyouka-.*\.jpg$/);
  await decoded(img);
  expect(requests.filter(url => url.includes('favorites-1')))
    .toEqual(['/art/favorites-1.jpg', '/art/favorites-1-detail.jpg']);
});

test('a slow successful response cancels the fallback without shifting the card', async ({ page }) => {
  const { requests } = await catalog(page);
  await page.clock.install();
  const slow = Promise.withResolvers();
  await page.route('**/art/favorites-1.jpg', route => slow.resolve(route));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const pending = await slow.promise;
  const first = active(page).getByRole('link', { name: 'favorites-1' });
  await expect(first.getByRole('status', { name: 'Loading artwork' })).toBeVisible();
  const before = await first.boundingBox();
  await page.clock.fastForward(8_000);
  await pending.fulfill({ path: 'public/anime/hyouka.jpg' });
  await decoded(first.locator('img'));
  await page.clock.fastForward(15_000);
  await expect(first.locator('img')).toHaveAttribute('src', '/art/favorites-1.jpg');
  expect(await first.boundingBox()).toEqual(before);
  expect(requests).not.toContain('/art/favorites-1-detail.jpg');
});
