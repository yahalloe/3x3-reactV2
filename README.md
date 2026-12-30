<h1 align="center">Yahalloe’s 3×3</h1>

<p align="center">A personal anime archive, nine favorites at a time.</p>

<p align="center">
  <strong><a href="https://yahallo.me">Visit the archive</a></strong> ·
  <a href="https://yahallo.me/collections">Browse collections</a> ·
  <a href="https://yahallo.me/about">About</a> ·
  <a href="https://yahallo.me/resume">Résumé</a>
</p>

---

I pick nine shows for each collection and write a short note about why each one stayed with me. Open a cover to read the note, find streaming links, or move to the next show.

Start with [romcom](https://yahallo.me/romcom), [drama](https://yahallo.me/drama), or [music](https://yahallo.me/music).

## Run locally

Use Node.js 24 or newer and npm. The bundled catalog lets you explore the archive without a Supabase account.

```sh
git clone https://github.com/yahalloe/3x3-reactV2.git
cd 3x3-reactV2
npm install --no-package-lock
npm run dev
```

Open the local URL printed by Vite. To edit the catalog, follow the [Supabase setup guide](docs/editor.md#setup) and visit `/admin`.

## Development

The archive uses React, TypeScript, React Router, and Tailwind CSS. Vite builds the site for Vercel.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check the source with ESLint |
| `node --test tests/*.test.mjs` | Run the test suite |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the production build locally |

## Where to make changes

| Task | Start here |
| --- | --- |
| Change a page or route | [Pages](src/pages) · [Router](src/App.tsx) |
| Update shared UI | [Components](src/components) · [Styles](src/styles) |
| Edit collections, notes, or artwork | [Editor guide](docs/editor.md) |
| Update the résumé or downloadable PDF | [Résumé files](public/resume) |
| Check navigation, accessibility, or offline behavior | [Public archive QA](docs/public-ux-qa.md) |

## Try the editor locally

Run `npm run studio` and open [the local editor](http://127.0.0.1:5173/admin). This uses a temporary database, with no sign-in or deployment. See [the editor guide](docs/editor.md) for details and production setup.

Run `node --test tests/*.test.mjs` for the unit, database and build checks. Install Chromium with `npx playwright install chromium`, then run `npm run test:studio` for touch gestures, the mobile editor workflow and image export. The browser tests use a separate temporary server on port 5189.

GitHub runs lint, the tests, the build and both browser suites on every pull request and every push to `main`. See [the workflow](.github/workflows/checks.yml).
