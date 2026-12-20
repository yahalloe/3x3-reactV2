# Archive editor

[Back to the project](../README.md)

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

## Add a show

1. In **Anime**, choose **New anime** and search by title. Check the cover and season before selecting a result.
2. Review the imported title, synopsis, and image URLs. Fill in any missing fields. Search results only change the draft.
3. Choose a collection and a free square on the 3×3 grid. The editor checks availability again when you save.
4. Review the artwork and select **Save anime**.

**Collections** uses the same position picker. Empty squares remain visible on desktop. Older entries with duplicate or invalid positions remain available for correction.

## Choose artwork

Open **Artwork & framing** → **Browse API artwork**. The picker combines Jikan pictures with original Kitsu posters and banners. Kitsu artwork must match a MyAnimeList or Kitsu ID. If one provider fails, the other provider’s results remain available.

Select an image and compare the square card with the detail preview. Click the crop or use the positioning controls to adjust the focal point. Lock the artwork to protect it from catalog refreshes, then select **Save anime**. Supabase stores the image URLs, lock state, and focal coordinates from 0 to 100.

Public cards load the saved image directly. The first cover takes priority and lower rows load lazily. The detail page can fetch a synopsis independently of the cover.

## Notes, site copy, and account

- **Comments** stores one personal note per show in `editor_note`. Preview it and press Ctrl+Enter or Cmd+Enter to save. Editing metadata preserves the note.
- **Site copy** controls the text shown across the archive.
- **Account** verifies the current password before changing it through Supabase Auth.

## Catalog maintenance

Search falls back to Kitsu when Jikan encounters network errors, rate limits, or server failures. Imports use `mal-ID` slugs when a MyAnimeList mapping exists. Unmapped Kitsu entries keep their cover and synopsis under a `kitsu-ID` slug.

For ambiguous titles or specific seasons, check the slug mappings in [jikan.ts](../src/lib/jikan.ts). Jikan requests are paced 1.1 seconds apart, with bounded retries and a 24-hour browser cache for successful responses.

[prepare-api-artwork.mjs](../scripts/prepare-api-artwork.mjs) matches local covers to Kitsu originals by MyAnimeList ID and prints conditional SQL for review. It never writes to Supabase. The [artwork migration](../supabase/migrations/202609100002_artwork_selection.sql) adds the lock and focal coordinates used by the [poster refresh](../supabase/migrations/202609110001_api_posters.sql).

## Personal notes

Under **Anime → Details → Your take**, expand **Personal notes and soundtrack**. Draft suggestions are optional. Review and personalize them before publishing. A line beginning with `Spoiler: ` creates a disclosure. A line beginning with `Spotify: ` followed by a public Spotify track URL offers a player that loads only on request.

## Responsive artwork and social cards

The live catalog still reads from Supabase. The public fallback, optimized images, and static previews use a checked-in snapshot. After publishing new shows or replacing covers, refresh them from the project root with Node 24 and the public project settings in `.env.local`.

```sh
node --env-file=.env.local scripts/prepare-posters.mjs --refresh
npm run build
node --test tests/*.test.mjs
```

Review and commit `scripts/published.json`, `src/lib/posters.json`, and `public/anime/responsive/` together. Review obsolete image files when removing a title. The script accepts local posters and Kitsu, MyAnimeList, and AniList artwork. An unknown source keeps using its original URL until optimized. Browser downloads require same-origin or CORS-enabled artwork.

The build writes per-show HTML and social JPEGs to `dist/`. Check a direct anime URL with `npm run preview`. The history comparison uses the September 2026 list in `animeData.tsx` as a fixed baseline.
