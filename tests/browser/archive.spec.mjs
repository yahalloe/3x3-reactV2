import { test, expect } from '@playwright/test';
import { active, catalog } from './catalog.mjs';

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test('arrow keys leave an open collection menu alone and still turn detail pages', async ({ page }) => {
  await catalog(page);
  await page.goto('/anime/favorites-1');
  const menu = page.getByRole('button', { name: '3×3’s' });
  await menu.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: /All-time favorites/ }).first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(page).toHaveURL(/\/anime\/favorites-1$/);
  await page.locator('#main-content').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/\/anime\/favorites-2$/);
});

test('a real published slug takes precedence over a legacy redirect', async ({ page }) => {
  const { anime } = await catalog(page);
  anime[0].slug = 'hunter';
  anime[1].slug = 'hunter-x-hunter';
  await page.goto('/anime/hunter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('favorites-1');
  anime[0].slug = 'renamed';
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('favorites-2');
});

test('a catalog with no published shelves explains the empty state', async ({ page }) => {
  const { collections, anime } = await catalog(page);
  collections.length = anime.length = 0;
  await page.goto('/');
  await expect(page.getByRole('main')).toContainText('No collections are published yet');
  await expect(page.locator('[data-show]')).toHaveCount(0);
});

test('a missing collection deep link does not silently open favorites', async ({ page }) => {
  const { collections } = await catalog(page);
  collections.pop();
  await page.goto('/romcom');
  await expect(page.getByRole('navigation', { name: 'Page recovery' })).toBeVisible();
  await expect(page).toHaveURL(/\/romcom$/);
});

test('the bundled archive never links Music to a Drama placeholder', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.route('**/rest/v1/**', route => route.fulfill({ status: 400, json: { message: 'offline' } }));
  await page.goto('/music');
  await expect(page.getByRole('button', { name: 'Retry connection' })).toBeVisible();
  const links = active(page).getByRole('link');
  await expect(links).toHaveCount(1);
  await expect(page.locator('[data-show=dunno]')).toHaveCount(0);
  await links.first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Re:Creators');
  await expect(page.getByRole('link', { name: 'Back to collection' })).toHaveAttribute('href', '/?shelf=music');
});

test('home exposes a banner and a single card label including its visible position', async ({ page }) => {
  await catalog(page);
  await page.goto('/');
  await expect(page.getByRole('banner').getByRole('link', { name: /archive home/ })).toBeVisible();
  const first = active(page).getByRole('link').first();
  await expect(first).toHaveAccessibleName('1 / 9 favorites-1');
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(first).toHaveAccessibleName('favorites-1');
  await expect(first.locator('img')).toHaveAttribute('alt', '');
});

test.describe('offline navigation', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the installed app reloads a saved shelf and a trailing-slash route offline', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright service worker inspection requires Chromium');
    await catalog(page);
    await page.goto('/');
    await expect(active(page).getByRole('link')).toHaveCount(9);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.unroute('**/rest/v1/**');
    await context.setOffline(true);
    const response = await page.goto('/?shelf=romcom');
    expect(response.fromServiceWorker()).toBe(true);
    await expect(active(page).getByRole('link').first()).toContainText('romcom-1');
    await expect(page.locator('.shelf-rail')).toHaveCSS('display', 'flex');
    await page.goto('/about/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('About me');
  });
});

test('an untouched seed stays out of public lists until it is edited', async ({ page }) => {
  const { anime } = await catalog(page);
  const seed = anime[1];
  Object.assign(seed, {
    slug: 'dunno', title: 'Dunno', card_image_url: '/anime/question.webp',
    detail_image_url: '/anime/question.webp',
    synopsis: 'A small placeholder for future music-focused picks in the collection.',
  });
  await page.goto('/');
  await expect(active(page).getByRole('link')).toHaveCount(8);
  await active(page).getByRole('link').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('favorites-1');
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/\/anime\/favorites-3$/);
  seed.title = 'A newly published show';
  await page.goto('/anime/dunno');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(seed.title);
});

test('both Anime Picker links point to the same current site', async ({ page }) => {
  await catalog(page);
  await page.goto('/about');
  for (const landmark of ['main', 'contentinfo']) {
    await expect(page.getByRole(landmark).getByRole('link', { name: /Anime Picker/ }))
      .toHaveAttribute('href', 'https://picker.yahallo.me');
  }
});

test('About and Collections keep the page heading inside main with one site banner', async ({ page }) => {
  await catalog(page);
  for (const path of ['/about', '/collections']) {
    await page.goto(path);
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
  }
});

test('the mobile menu keeps Résumé while the footer keeps Editor', async ({ page }) => {
  await catalog(page);
  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await navigation.getByRole('button', { name: '3×3’s' }).click();
  await expect(navigation.getByRole('link', { name: 'Résumé' })).toHaveAttribute('href', '/resume');
  await expect(navigation.locator('a[href="/admin"]')).toHaveCount(0);
  await page.goto('/about');
  const footer = page.getByRole('navigation', { name: 'Footer navigation' });
  await expect(footer.getByRole('link', { name: 'Editor' })).toBeVisible();
  await expect(footer.locator('a[href="/resume"]')).toHaveCount(0);
});

test('desktop detail controls follow the current shelf', async ({ page }) => {
  await catalog(page);
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto('/anime/favorites-1');
  const controls = page.getByRole('navigation', { name: 'Shows in this collection' });
  await controls.getByRole('link', { name: /Next show/ }).click();
  await expect(page).toHaveURL(/\/anime\/favorites-2$/);
  await controls.getByRole('link', { name: /Previous show/ }).press('Enter');
  await expect(page).toHaveURL(/\/anime\/favorites-1$/);
});
