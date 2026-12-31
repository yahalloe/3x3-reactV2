# Archive editor

[Back to the project](../README.md)

## Local Studio preview

Run `npm run studio` and visit [Archive studio](http://127.0.0.1:5173/admin). This loopback-only server loads the checked-in archive into an in-memory PostgreSQL database. Drafts, publishing, Trash and restore operate on that copy. Stopping the server discards database changes. The browser can retain local drafts. Searches and remote artwork still use external catalog providers. Account management and real deployments are disabled.

Use `npm run dev` for the regular authenticated editor. This can write to the Supabase project configured in your environment.

## Setup

1. Create a Supabase project. For a fresh database, run the [SQL migrations](../supabase/migrations) in filename order. The first migration creates the schema and seeds the archive. For an existing database, review and apply only pending migrations.
2. Copy [`.env.example`](../.env.example) to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the project’s Connect panel.
3. Create an administrator in Supabase Auth. Replace the example email below and run the query in the SQL Editor.

   ```sql
   insert into public.content_admins (user_id)
   select id from auth.users where email = 'your-email@example.com';
   ```

4. Restart Vite, open `/admin`, and sign in.

> [!IMPORTANT]
> Vite exposes `VITE_*` values to the browser. Keep service-role keys and provider secrets out of these variables. Supabase row-level security limits visitors to published content and reserves edits for users in `content_admins`.

## Find your way around

Studio opens on your 3×3, laid out as visitors see it, with your unpublished changes already in place. The tabs along the top open the other shelves. The magnifying glass finds any show, and **•••** holds **Drafts**, **Site text**, **Collections**, **Account**, **Add a show** and the theme.

| Keys | What they do |
| --- | --- |
| <kbd>⌘K</kbd> or <kbd>Ctrl+K</kbd> | Find a show |
| Arrow keys on the board | Go to another spot |
| <kbd>Shift</kbd> and an arrow key | Move the show to that spot |
| <kbd>←</kbd> and <kbd>→</kbd> while a show is open | Open the previous or next show |
| <kbd>Esc</kbd> | Close the show |
| <kbd>⌘S</kbd> or <kbd>Ctrl+S</kbd> | Save drafts right away |

Each show, shelf and page has its own address, such as `/admin?show=hyouka` or `/admin?tab=site`, so a refresh or the browser’s Back button keeps your place. Touch feedback depends on device support and is disabled with Reduce Motion.

## Edit a show

Tap a poster. The show opens beside the board, or in a sheet over it on a phone, and the board updates while you type. Close the panel by tapping the poster again, or by pulling the sheet down. The arrows at the top go through the shelf.

Every edit saves to a private draft about a second after you stop typing, and closing a show saves it right away. The board marks shows that differ from the site with **Draft**, **New** or **Hidden**. **Preview its page** shows the draft as a page, and **Discard changes** goes back to the published version.

- **Shelf** moves the show to the first free spot of another collection.
- **Show on your site** hides a show from visitors, or brings it back, once you publish. A hidden show keeps its spot.
- **More settings** has the web address, and a search that replaces the title, synopsis and artwork from the catalog.
- **Move to Trash** takes the show off your site right away, after asking.

The title and introduction above the board can be edited there too.

If the published version changed after a draft was saved, for example on another device, Studio asks which one to keep.

## Publish

A **Publish** button appears as soon as something differs from your site, and counts the changes. It opens a list of what will change. Untick anything that should wait, then choose **Publish**. Anything that isn’t ready, such as a show without artwork, says what it needs and stays out.

If part of it fails, the list opens again with the reason, and only those changes are left.

## Rearrange a shelf

Drag a poster to another spot at any time. On a phone, hold it for a moment first. The two shows trade places. The new order waits in this browser until you publish, and then every show moves at once.

> [!IMPORTANT]
> The database needs [`202612300001_arrange_shelf.sql`](../supabase/migrations/202612300001_arrange_shelf.sql), run once in the Supabase SQL editor. It adds the function that moves the shows and doesn’t change any content. Without it, publishing an order moves nothing and says the update is missing, and the rest of Studio works.

## Add a show

1. Choose the **+** in an empty spot, or **Add a show** in the menu for the first free one on the shelf you’re looking at. When that shelf is full, the show goes to the next one with room.
2. Search by title, and check the cover and season before selecting a result. It appears on the board as a private draft, with its title, synopsis and artwork filled in. **Fill it in by hand** starts an empty one.
3. Edit it like any other show, then publish it.

**Collections** sets the title, introduction, web address and menu order of a shelf, and adds new ones. Older shows without a free spot of their own appear under the board as **Waiting for a spot**.

## Choose artwork

Choose **Change picture**. The picker lists posters from Kitsu, AniList and MyAnimeList, then banners from Kitsu and AniList. Kitsu comes first because its posters are usually the largest. If one service fails, results from the others remain available. [Catalog maintenance](#catalog-maintenance) explains how shows are matched.

Drag the picture in the panel to choose what stays in view, or focus it and use the arrow keys. The board follows, and it uses the same crops as your site: wide on a computer, tall on a phone. **Reset framing** returns to the site’s own crop from [framing.ts](../src/lib/framing.ts). Choosing or framing artwork also protects it from being swapped for a sharper copy, which you can turn off under **Use an image link**. Supabase stores the image URLs, that choice, and focal coordinates from 0 to 100.

Public cards load the saved image directly. The first cover takes priority and lower rows load lazily. The detail page can fetch a synopsis independently of the cover.

## Notes, site copy, and account

- **Archive note** saves to your draft automatically. While it is empty, visitors see the show’s built-in note, if it has one. Open **Preview its page** to check formatting before publishing.
- **Drafts** lists saved drafts, Trash and earlier versions.
- **Site text** controls the homepage, About page and footer.
- **Account** verifies the current password before changing it through Supabase Auth.

## Catalog maintenance

Search uses AniList, and Kitsu when AniList fails or finds nothing. Imports use `mal-ID` slugs when a MyAnimeList mapping exists. Unmapped Kitsu entries keep their cover and synopsis under a `kitsu-ID` slug.

**Change picture** looks shows up by MyAnimeList ID in [artworkGallery.ts](../src/lib/artworkGallery.ts). The ID comes from the `mal-ID` slug or the slug list in [jikan.ts](../src/lib/jikan.ts). Without one, the title must match an AniList title exactly, so a sequel is never substituted. For a show that finds nothing or the wrong season, add its slug to that list.

MyAnimeList posters come through [Tenrai](https://tenrai.org), a free community service that replaced Jikan after it [closed in October 2026](https://github.com/jikan-me/jikan-rest/issues/613). None of these services needs an account or key.

[prepare-api-artwork.mjs](../scripts/prepare-api-artwork.mjs) matches local covers to Kitsu originals by MyAnimeList ID and prints conditional SQL for review. It never writes to Supabase. The [artwork migration](../supabase/migrations/202609100002_artwork_selection.sql) adds the lock and focal coordinates used by the [poster refresh](../supabase/migrations/202609110001_api_posters.sql).

## Personal notes

Under **Archive note** in a show, expand **Add a spoiler, soundtrack or favorite**. Draft suggestions are optional. Review and personalize them before publishing. A line beginning with `Spoiler: ` creates a disclosure. A line beginning with `Spotify: ` followed by a public Spotify track URL offers a player that loads only on request. An `https://` address in a note becomes a link.

## Responsive artwork and social cards

### Production rollout

1. On an existing database, run the read-only [audit](../scripts/audit-content.sql) privately, review any duplicate or invalid active positions and correct them before applying the [slots migration](../supabase/migrations/202612200001_archive_slots.sql). Hidden shows retain their place. Trash releases it. Favorites uses collection position 0, additional collections use 1–9, and anime positions use 0–8 within each collection.
2. In the Vercel project, create a [Deploy Hook](https://vercel.com/docs/deploy-hooks) for the production branch. Set `ARCHIVE_DEPLOY_HOOK` as a production-only secret alongside the two public Supabase settings. Keep the hook out of client code and Git. Enable Vercel system environment variables and deploy the updated code once. Use `npm run build` as the build command.
3. Publish a change or move a show to Trash. After the database confirms the write, Studio calls `POST /api/rebuild`. The server checks the current user's admin grant through Supabase before requesting a build. Collection and site copy changes also request builds. Autosaving drafts does not. Studio only speaks up when that request fails, with a button that repeats it without publishing again. Check Vercel for completion.

The public app refreshes data directly from Supabase. Existing static HTML and link previews can remain visible until a successful build, and previously cached or downloaded files may persist. A failed or interrupted request can also be retried by redeploying on Vercel.

### Refresh the local snapshot

Configured Vercel builds refresh the catalog automatically. For an offline copy, run the following from the project root with Node 24 and the public project settings in `.env.local`.

```sh
node --env-file=.env.local scripts/prepare-posters.mjs --refresh
npm run build
node --test tests/*.test.mjs
```

Review changes to `scripts/settings.json`, `scripts/shelves.json`, `scripts/published.json`, `src/lib/posters.json`, and `public/anime/responsive/` together. Review obsolete image files when removing a title. The script accepts local posters and Kitsu, MyAnimeList, and AniList artwork. Unsupported artwork origins fail the build. Choose a supported source or a local poster before publishing. Browser downloads require same-origin or CORS-enabled artwork.

Poster sizes and quality are set in [variants.mjs](../scripts/variants.mjs). After changing them, bump `recipe` there and run `node scripts/prepare-posters.mjs --reencode` to rebuild every saved poster without contacting the artwork providers. Delete the files that `src/lib/posters.json` no longer lists.

The build writes per-show HTML and social JPEGs to `dist/`. [cards.ts](../scripts/cards.ts) draws the 1200×630 link previews. Check a direct anime URL with `npm run preview`.

Studio saves the path of a cover from [covers.ts](../src/lib/covers.ts) with the show. When replacing one of those covers, add the old path to `originals` so that saved shows pick up the new artwork. [framing.ts](../src/lib/framing.ts) sets the default crop of each poster on a board.

### Save a year

The [history page](../src/pages/History.tsx) starts with the September 2026 list in `scripts/original-art.json`, followed by the years in `scripts/history.json`. At the end of a year, refresh the local snapshot as above, then run `node scripts/save-year.mjs` to add the current favorites. The latest saved year appears on the page once today's picks or artwork differ from it.
