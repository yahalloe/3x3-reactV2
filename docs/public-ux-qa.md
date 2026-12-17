# Public archive UX checks

Verified on 2026-09-12 in the local in-app Chromium browser.

- Checked document overflow at exactly 320, 375, 390, 430, 768, 1024 and 1440 CSS pixels on Home, Romcom, Drama, an anime detail, Other Collections, About and 404: all 49 checks passed.
- Visually reviewed narrow mobile Home/detail and desktop category/detail layouts.
- Condensed control updates its pressed state; cards navigate to the intended anime.
- Enter activates Next anime; route changes focus the main content. Skip to content also focuses it.
- Verified active category links, explicit parent links, breadcrumbs, and adjacent anime destinations.
- `tests/ui-states.html` exercises broken remote artwork with a local fallback, a terminal unavailable-artwork state, and page skeletons. Both image recovery states verified in the browser.
- Ran an isolated Vite instance with an unreachable Supabase URL: a direct anime route retained bundled synopsis, images, streaming links and adjacent navigation, alongside a retry banner. No production environment settings were changed.
- Unit tests cover navigation aliases, invalid cached content, empty catalogs, and unpublished-content exclusion, alongside the existing API/artwork tests.
- TypeScript and production build pass. This is targeted accessibility testing, not a full WCAG audit or physical-device test.

## Public archive browser tests

After installing npm dependencies, install the Playwright browsers once and run the suite.

```sh
npx playwright install chromium firefox webkit
npm run test:browser
```

On Linux, add `--with-deps` to the install command if system libraries are missing. To run a single engine, use `npm run test:browser -- --project=chromium`. To investigate a failure, open the trace with the command printed in the test output.

The suite builds a separate production bundle and serves it on `127.0.0.1:4178`. Playwright supplies catalog responses and intercepts image failures. Most tests block service workers to control the network. The offline test enables the real service worker in Chromium, waits for installation, disconnects the browser and opens a saved shelf and a trailing-slash URL. The other tests run in Chromium, Firefox and WebKit. The suite needs no Supabase account and does not measure live network latency.

- Check empty catalogs, missing collections, exact slugs that overlap legacy aliases, and the transition from a placeholder to an edited show.
- Confirm arrow keys leave the collection menu alone, Escape returns focus, and the card names follow their visible labels.
- Scroll through all nine images, switch shelves, navigate by keyboard, return to the selected card and resize across the 700px breakpoint.
- Check that distant covers stay deferred, a neighboring shelf cannot time out at the screen edge, and a slow success preserves card geometry. Browsers choose how far ahead to fetch, so the suite avoids requiring an exact initial request count.
- Exercise stalled requests, missing files, corrupt bytes, duplicate sources, bundled artwork, unavailable states, saved catalog recovery and retry.
- Decode the shipped Hunter × Hunter WebP, enforce its dimensions and a 150 KB size budget, and check that locked artwork keeps the editor's selection.

## Data failure architecture

Supabase remains the editable source of truth. Successful reads save only published content to browser storage. On a first-load failure the app uses that snapshot, or the bundled catalog if no snapshot exists. A later failed refresh preserves the current catalog. Reads have an eight-second timeout and an explicit retry action; empty successful catalogs are never replaced with sample content.

Public pages render stored synopsis and saved artwork directly, without waiting for external anime metadata APIs. Images reserve their layout space, show skeletons while loading, then use a local fallback where one exists or an unavailable state. Eager images have a bounded timeout; below-the-fold images use native lazy loading.
