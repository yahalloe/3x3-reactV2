import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink } from "node:fs/promises";

const snake = (obj) =>
  Object.fromEntries(
    Object.entries(obj).map(([key, value]) => [
      key.replace(/[A-Z]/g, (letter) => "_" + letter.toLowerCase()),
      value,
    ]),
  );

test("a deploy builds new pages, optimized posters and previews, then drops withdrawn pages", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "yahallo-build-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  // Keep generated files and Vite caches separate from the running site.
  const local = (name) => join(dir, name);
  const read = (name) => readFile(local(name), "utf8");
  for (const name of [
    "src",
    "scripts",
    "public",
    "index.html",
    "package.json",
    "vite.config.ts",
    "vercel.json",
  ]) {
    await cp(name, local(name), { recursive: true });
  }
  await mkdir(local("node_modules"));
  for (const name of await readdir("node_modules")) {
    if (!name.startsWith("."))
      await symlink(join(process.cwd(), "node_modules", name), local("node_modules/" + name), "junction");
  }
  const catalog = JSON.parse(await read("scripts/published.json"));
  const shows = catalog.map((show) => ({ ...snake(show), collections: { slug: show.collectionSlug } }));
  const settings = snake(JSON.parse(await read("scripts/settings.json")));
  const shelves = JSON.parse(await read("scripts/shelves.json")).map(snake);
  const poster = "/anime/local-fixture.jpg";
  await cp("public/anime/hyouka.jpg", local("public" + poster));
  shows.push({
    ...shows[0],
    id: "00000000-0000-0000-0000-000000000123",
    slug: "local-fixture",
    title: "Test show",
    collections: { slug: "music" },
    sort_order: 6,
    card_image_url: poster,
    detail_image_url: poster,
    artwork_locked: true,
  });
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/rest/v1/site_settings")
      return res.end(JSON.stringify([{ ...settings, about_body: "New bio from the editor" }]));
    if (
      url.searchParams.get("is_published") !== "eq.true" ||
      url.searchParams.get("deleted_at") !== "is.null"
    )
      return res.writeHead(400).end();
    res.end(JSON.stringify(url.pathname === "/rest/v1/collections" ? shelves : shows));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const env = {
    ...process.env,
    VERCEL: "1",
    VITE_SUPABASE_URL: "http://127.0.0.1:" + server.address().port,
    VITE_SUPABASE_PUBLISHABLE_KEY: "fixture",
  };
  const run = async (...args) => promisify(execFile)(process.execPath, args, { cwd: dir, env });
  async function build() {
    await run("scripts/prepare-posters.mjs", "--build");
    await run("node_modules/vite/bin/vite.js", "build");
    await run("scripts/verify-build.mjs");
  }
  await build();
  assert.match(await read("dist/about.html"), /New bio from the editor/);
  const html = await read("dist/anime/local-fixture.html");
  assert.match(html, /og:image.*local-fixture\.jpg/);
  assert.match(html, /local-fixture-.*\.avif/);
  assert.match(html, /local-fixture-.*\.webp/);
  assert.match(await read("dist/sitemap.xml"), /local-fixture/);
  shows.pop();
  await build();
  assert.doesNotMatch(await read("dist/sitemap.xml"), /local-fixture/);
  for (const name of ["anime/local-fixture.html", "social/local-fixture.jpg"]) {
    await assert.rejects(read("dist/" + name), { code: "ENOENT" });
  }
});
