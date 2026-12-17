function makeCollections() {
  return ['favorites', 'romcom'].map((slug, sort_order) => ({
    id: slug, slug, sort_order, is_published: true, cover_image_url: '/onigiri.svg',
    title: ['All-time favorites', 'The romcom shelf'][sort_order],
    eyebrow: '', description: 'Nine picks',
  }));
}

// Unique URLs make browser prefetches observable independently of the DOM.
export async function catalog(page) {
  const collections = makeCollections();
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
  return { collections, anime, requests };
}

export function active(page) {
  return page.locator('section[data-shelf][aria-hidden=false]');
}
