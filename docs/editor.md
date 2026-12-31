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

## Edit a show

Open **Anime** and tap a poster. Search by title or web address, or filter by shelf. Tap the cover to change artwork or the shelf name to move the show. **Preview** shows your draft. **Publish changes** lists what will change, then updates the public entry. Your draft is what you see each time you open the show, until you publish it or choose **Discard changes**.

Every edit saves to a private draft about a second after you stop typing, and leaving a show or pressing <kbd>⌘S</kbd> or <kbd>Ctrl+S</kbd> saves it right away. **← All shows** and the browser’s Back button return to the same search and scroll position. Shows with a draft have a **Draft** label, and shows you started but never published are listed first under **Not published yet**.

Each show and section has its own address, such as `/admin?show=hyouka` or `/admin?tab=site`, so a refresh keeps your place. Touch feedback depends on device support and is disabled with Reduce Motion.

If the published version changed after a draft was saved, for example on another device, Studio asks which one to keep.

## Rearrange a shelf

Choose **Rearrange** next to a shelf in **Anime**. Drag a show to another spot, tap two shows to swap them, or focus a show and use the arrow keys. **Save order** updates the site for every show at once.

> [!IMPORTANT]
> The database needs [`202612300001_arrange_shelf.sql`](../supabase/migrations/202612300001_arrange_shelf.sql), run once in the Supabase SQL editor. It adds the function that moves the shows and doesn’t change any content. Without it, **Save order** moves nothing and says the update is missing, and the rest of Studio works.

## Add a show

1. In **Anime**, choose **+ Add show**, or the **+** at the end of a shelf to start in that collection. Search by title, and check the cover and season before selecting a result.
2. Review the imported title, synopsis, and artwork. Fill in any missing fields. Search results only change the draft.
3. Choose a collection and a free square on the 3×3 grid. The editor checks availability again when you save.
4. Review the artwork and select **Publish show**.

**Collections** uses the same position picker for the order of the collection menu. Older entries with duplicate or invalid positions remain available for correction.

## Choose artwork

Open **Artwork** → **Browse artwork**. The picker lists posters from Kitsu, AniList and MyAnimeList, then banners from Kitsu and AniList. Kitsu comes first because its posters are usually the largest. If one service fails, results from the others remain available. [Catalog maintenance](#catalog-maintenance) explains how shows are matched.

Under **Framing**, drag the picture to choose what stays in view, or use the buttons. The pictures use the same crops as the cards on a computer, the cards on a phone and the show page. **Reset framing** returns to the site’s own crop from [framing.ts](../src/lib/framing.ts). Choosing or framing artwork also protects it from being swapped for a sharper copy, which you can turn off under **Use an image link**. Supabase stores the image URLs, that choice, and focal coordinates from 0 to 100.

Public cards load the saved image directly. The first cover takes priority and lower rows load lazily. The detail page can fetch a synopsis independently of the cover.

## Notes, site copy, and account

- **Archive note** saves to your draft automatically. While it is empty, visitors see the show’s built-in note, if it has one. Open **Preview** to check formatting before publishing.
- **Drafts** lists saved drafts, Trash and previous versions.
- **Site** controls the text shown across the archive.
- **Account** verifies the current password before changing it through Supabase Auth.

## Catalog maintenance

Search uses AniList, and Kitsu when AniList fails or finds nothing. Imports use `mal-ID` slugs when a MyAnimeList mapping exists. Unmapped Kitsu entries keep their cover and synopsis under a `kitsu-ID` slug.

**Browse artwork** looks shows up by MyAnimeList ID in [artworkGallery.ts](../src/lib/artworkGallery.ts). The ID comes from the `mal-ID` slug or the slug list in [jikan.ts](../src/lib/jikan.ts). Without one, the title must match an AniList title exactly, so a sequel is never substituted. For a show that finds nothing or the wrong season, add its slug to that list.

MyAnimeList posters come through [Tenrai](https://tenrai.org), a free community service that replaced Jikan after it [closed in October 2026](https://github.com/jikan-me/jikan-rest/issues/613). None of these services needs an account or key.

[prepare-api-artwork.mjs](../scripts/prepare-api-artwork.mjs) matches local covers to Kitsu originals by MyAnimeList ID and prints conditional SQL for review. It never writes to Supabase. The [artwork migration](../supabase/migrations/202609100002_artwork_selection.sql) adds the lock and focal coordinates used by the [poster refresh](../supabase/migrations/202609110001_api_posters.sql).

## Personal notes

Under **Anime → Details**, expand **Add a spoiler, soundtrack or favorite**. Draft suggestions are optional. Review and personalize them before publishing. A line beginning with `Spoiler: ` creates a disclosure. A line beginning with `Spotify: ` followed by a public Spotify track URL offers a player that loads only on request. An `https://` address in a note becomes a link.

## Responsive artwork and social cards

### Production rollout

1. On an existing database, run the read-only [audit](../scripts/audit-content.sql) privately, review any duplicate or invalid active positions and correct them before applying the [slots migration](../supabase/migrations/202612200001_archive_slots.sql). Hidden shows retain their place. Trash releases it. Favorites uses collection position 0, additional collections use 1–9, and anime positions use 0–8 within each collection.
2. In the Vercel project, create a [Deploy Hook](https://vercel.com/docs/deploy-hooks) for the production branch. Set `ARCHIVE_DEPLOY_HOOK` as a production-only secret alongside the two public Supabase settings. Keep the hook out of client code and Git. Enable Vercel system environment variables and deploy the updated code once. Use `npm run build` as the build command.
3. Publish, unpublish or move a show to Trash. After the database confirms the write, Studio calls `POST /api/rebuild`. The server checks the current user's admin grant through Supabase before requesting a build. Collection and site copy changes also request builds. Autosaving drafts does not. The status banner confirms the request only. Check Vercel for completion. Retry from the banner without repeating the database write.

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
