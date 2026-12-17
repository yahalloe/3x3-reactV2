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
| `node --test tests/*.test.mjs` | Run the Node test suite |
| `npm run test:browser` | Run the [public archive browser tests](docs/public-ux-qa.md#public-archive-browser-tests) |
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
