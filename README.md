<h1 align="center">Yahallo’s 3×3</h1>

<p align="center">A personal anime archive, nine favorites at a time.</p>

<p align="center">
  <strong><a href="https://yahallo.me">Visit the archive</a></strong> ·
  <a href="https://yahallo.me/collections">Browse collections</a> ·
  <a href="https://yahallo.me/about">About</a> ·
  <a href="https://yahallo.me/resume">Résumé</a>
</p>

<p align="center">
  <a href="https://yahallo.me">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/home-dark.webp">
      <img src="docs/images/home-light.webp" width="800" alt="The home page: a grid of nine favorite anime with tabs for Favorites, Romcom, Drama and Music">
    </picture>
  </a>
</p>

I pick up to nine shows for each collection and write short notes about why they stayed with me. On the site you can:

- **Browse** the favorites, [romcom](https://yahallo.me/romcom), [drama](https://yahallo.me/drama) and [music](https://yahallo.me/music) collections.
- **Open a show** to read its note and synopsis, find where to watch it, and swipe to the next one.
- **Share** a collection as a link or a picture.
- **Look back** at [past favorites](https://yahallo.me/history) next to today’s.

**On this page:** [Run it](#run-it-on-your-computer) · [Try the editor](#try-the-editor) · [How it works](#how-it-works) · [Find the code](#find-the-code) · [Check your changes](#check-your-changes) · [Put it online](#put-it-online)

## Run it on your computer

You need [Node.js](https://nodejs.org) 24 or newer. You don’t need an account or a database, because the project includes a saved copy of the archive.

```sh
git clone https://github.com/yahalloe/3x3-reactV2.git
cd 3x3-reactV2
npm install --no-package-lock
npm run dev
```

Open the address it prints, usually `http://localhost:5173`. The page updates as you edit the code.

The project locks its package versions in `bun.lock`, so `--no-package-lock` stops npm from adding a second lock file. If you use [Bun](https://bun.sh), run `bun install` instead.

## Try the editor

Shows, notes and collections are edited in **Studio**, a private page at `/admin`. To try it safely, stop `npm run dev` and run:

```sh
npm run studio
```

Then open <http://127.0.0.1:5173/admin>. There is no sign-in, and nothing you do there reaches the real site. Published changes disappear when you stop the command.

The [editor guide](docs/editor.md) explains how to add shows, choose artwork and write notes.

## How it works

The site is built with [React](https://react.dev), [TypeScript](https://www.typescriptlang.org) and [Vite](https://vite.dev). [Supabase](https://supabase.com) stores the content, and [Vercel](https://vercel.com) hosts the site.

```mermaid
flowchart TD
  studio["Studio<br>where shows are edited"]
  db[("Supabase<br>the live content")]
  build["Vercel build<br>makes pages and posters"]
  visitor["Visitor’s browser"]

  studio -- "1. publish" --> db
  studio -- "2. ask for a rebuild" --> build
  db -- "published content" --> build
  build -- "ready-made pages" --> visitor
  db -- "newest content" --> visitor
```

### Where the content lives

There are two copies of the content:

| Copy | Where | Used for |
| --- | --- | --- |
| **Live** | Supabase | Editing in Studio, and showing visitors the newest content |
| **Saved** | `settings.json`, `shelves.json` and `published.json` in [`scripts/`](scripts) | Building the pages, and showing the archive when Supabase isn’t set up or can’t be reached |

Every Vercel build starts from the live copy. The saved copy in Git changes only when you [refresh it](docs/editor.md#refresh-the-local-snapshot) and commit the result, so it can be older than the live site.

### When someone visits

1. The browser gets a ready-made HTML page, so the shows appear before the app has loaded.
2. React takes over in [`main.tsx`](src/main.tsx). [`ContentProvider.tsx`](src/content/ContentProvider.tsx) holds the shows, collections and site text for every page.
3. The app asks Supabase for the newest published content, updates the page, and keeps a copy in the browser.
4. If Supabase can’t be reached, visitors see the copy in their browser, or the saved copy if they have none, with a button to try again.

[`offline.js`](src/offline.js) also keeps the app’s files and recently seen posters, so the archive can open without a connection.

### When you publish

1. Studio saves a private draft while you type.
2. **Publish** lists everything you changed, then replaces the public version with your drafts. The previous versions stay in Studio, under **Drafts**.
3. Studio calls [`api/rebuild.js`](api/rebuild.js), which checks that you are an editor and asks Vercel to rebuild the site.
4. Visitors get the new content the next time they open or return to the site. The ready-made pages and link previews catch up when the rebuild finishes.

### What the build does

`npm run build` runs these steps in order and puts the finished site in `dist/`:

1. [`prepare-posters.mjs`](scripts/prepare-posters.mjs) gets the live content and saves each poster in several sizes. This only happens on Vercel. On your computer, the build uses the saved copy.
2. TypeScript checks the code for mistakes.
3. Vite bundles the app. Then [`social.ts`](scripts/social.ts) writes an HTML page for every collection and show, and [`cards.ts`](scripts/cards.ts) draws the pictures that appear when someone shares a link.
4. [`verify-build.mjs`](scripts/verify-build.mjs) checks that every page has its title, description, preview picture and posters.

## Find the code

### Words used in the code

| Word | Meaning |
| --- | --- |
| Board, or 3×3 | A grid of up to nine shows |
| Shelf | Another name for a collection |
| Slug | The short name in an address, such as `hyouka` in `/anime/hyouka` |
| Studio | The private editor at `/admin` |
| Snapshot | A saved copy of the published content |

### Folders

| Folder | What’s inside |
| --- | --- |
| [`src/pages`](src/pages) | The pages, such as Home, History and Studio |
| [`src/components`](src/components) | Pieces that pages are made of. Studio’s are in [`admin`](src/components/admin) |
| [`src/lib`](src/lib) | Logic with no page of its own, such as swiping, poster sizes and drafts |
| [`src/content`](src/content) | Loads the content and shares it with every page |
| [`src/styles`](src/styles) | Colors, fonts and layout |
| [`public`](public) | Files served as they are: posters, fonts, icons and the résumé |
| [`scripts`](scripts) | Build steps, the saved copy of the content, and the local Studio |
| [`api`](api) | The one server function, which asks Vercel for a rebuild |
| [`supabase/migrations`](supabase/migrations) | The SQL files that set up the database |
| [`tests`](tests) | Automatic tests |
| [`docs`](docs) | The editor guide, and notes from the September 2026 accessibility and offline checks |

### Pages

[`App.tsx`](src/App.tsx) connects each address to its page.

| Address | File |
| --- | --- |
| `/`, `/romcom`, `/drama`, `/music`, `/collection/…` | [`Home.tsx`](src/pages/Home.tsx) |
| `/anime/…` | [`AnimePage.tsx`](src/components/AnimePage.tsx) |
| `/collections` | [`Collections.tsx`](src/pages/Collections.tsx) |
| `/history` | [`History.tsx`](src/pages/History.tsx) |
| `/about` | [`About.tsx`](src/pages/About.tsx) |
| `/admin` | [`Admin.tsx`](src/pages/Admin.tsx) |
| `/resume` | [`public/resume`](public/resume). The live site opens the PDF |
| Anything else | [`NotFound.tsx`](src/pages/NotFound.tsx) |

### Where to change things

Use [Studio](docs/editor.md) to change shows, notes, collections, artwork and most of the site’s text. For everything else:

| To change | Edit |
| --- | --- |
| Colors, fonts and spacing | [`archive.css`](src/styles/archive.css) for the site, [`studio.css`](src/styles/studio.css) for Studio |
| The header, theme button and footer | [`SiteNavigation.tsx`](src/components/SiteNavigation.tsx), [`Footer.tsx`](src/components/Footer.tsx) |
| Footer links | [`archiveLinks.ts`](src/content/archiveLinks.ts) |
| The short built-in notes on the cards. They also fill in when a show has no note in Studio | `notes` in [`archiveLabels.ts`](src/lib/archiveLabels.ts) |
| How notes show links, spoilers and songs | [`OpinionText.tsx`](src/components/OpinionText.tsx) |
| Swiping between shows, and the Shuffle spin | [`useCarousel.ts`](src/lib/useCarousel.ts) |
| The animation when a poster opens | [`posterTransition.ts`](src/lib/posterTransition.ts), and `view-transition` in [`archive.css`](src/styles/archive.css) |
| The Share and Shuffle buttons | [`ShelfActions.tsx`](src/components/ShelfActions.tsx) |
| The picture people download or share | [`exportImage.ts`](src/lib/exportImage.ts) |
| Which part of a poster shows on a board | [`framing.ts`](src/lib/framing.ts), or the artwork controls in Studio |
| A cover that needs sharper artwork | [`covers.ts`](src/lib/covers.ts) |
| Poster sizes and quality | [`variants.mjs`](scripts/variants.mjs) and [`posterSizes.ts`](src/lib/posterSizes.ts) |
| Page titles and descriptions in search results | [`pageMetadata.ts`](src/lib/pageMetadata.ts) and [`shelfTitle.ts`](src/lib/shelfTitle.ts) |
| Studio’s anime search | [`catalogSearch.ts`](src/lib/catalogSearch.ts), which tries AniList, then Kitsu |
| Studio’s board, dragging and side panel | [`Board.tsx`](src/components/admin/Board.tsx), [`useTileDrag.ts`](src/components/admin/useTileDrag.ts) and [`ShowPanel.tsx`](src/components/admin/ShowPanel.tsx). [`Workspace.tsx`](src/components/admin/Workspace.tsx) puts them together |
| Saving drafts, and what **Publish** sends | [`draftStore.ts`](src/lib/draftStore.ts), [`studioModel.ts`](src/lib/studioModel.ts) and [`publishChanges.ts`](src/lib/publishChanges.ts) |
| The years on the history page | [Save a year](docs/editor.md#save-a-year) |
| Redirects and caching | [`vercel.json`](vercel.json) |

Scripts create `src/lib/posters.json` and everything in `public/anime/responsive/`, so don’t edit those by hand. [Refresh the saved copy](docs/editor.md#refresh-the-local-snapshot) instead.

### Database tables

| Table | What it stores |
| --- | --- |
| `anime` | One row for each show |
| `collections` | One row for each collection |
| `site_settings` | The site title, About text and footer |
| `editor_drafts` | Private drafts that aren’t published yet |
| `content_revisions` | Earlier versions, for undoing a change |
| `content_admins` | Who can use Studio |

Supabase’s access rules let visitors read only published content. Only people in `content_admins` can make changes.

## Check your changes

| Command | What it does |
| --- | --- |
| `npm run lint` | Looks for common mistakes in the code |
| `npm run build` | Builds the finished site into `dist/` |
| `npm run preview` | Serves the finished site on your computer. Build it first |
| `node --test tests/*.test.mjs` | Tests the logic, the database rules and a full build |
| `node --test tests/homepage.browser.mjs` | Tests the finished site in a real browser. Build it first |
| `npm run test:studio` | Tests Studio, swiping and sharing in a real browser |

The two browser tests need Chromium. Install it once with `npx playwright install chromium`. No test touches the real site or its content.

GitHub runs lint, the build and all of these tests on every pull request and every change to `main`. The steps are in [`checks.yml`](.github/workflows/checks.yml).

## Put it online

The live site updates by itself each time a change is merged into `main`. Pull requests get their own preview address on Vercel.

To set up a new copy with a working Studio:

1. [Set up Supabase](docs/editor.md#setup). This creates the database and makes your account an editor.
2. Import the repository into Vercel, with `npm run build` as the build command.
3. Add the settings below, then [turn on automatic rebuilds](docs/editor.md#production-rollout).
4. Replace `https://yahallo.me` with your own address in [`pageMetadata.ts`](src/lib/pageMetadata.ts), [`ShelfActions.tsx`](src/components/ShelfActions.tsx) and [`verify-build.mjs`](scripts/verify-build.mjs).

| Setting | Where to add it | What it’s for |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `.env.local` and Vercel | The address of your Supabase project |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env.local` and Vercel | Lets the site read published content. Safe for visitors to see |
| `ARCHIVE_DEPLOY_HOOK` | Vercel production only | **Secret.** The address that starts a rebuild |

Anything that starts with `VITE_` is visible to visitors, so never put a secret in one. With `.env.local` in place, `npm run dev` connects Studio to your real content. Use `npm run studio` when you only want to experiment.
