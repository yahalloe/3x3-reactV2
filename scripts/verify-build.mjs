import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import sharp from "sharp";

const read = path => readFileSync("dist/" + path, "utf8");
const origin = "https://yahallo.me";
const urls = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map(match=>match[1]);
const catalog = JSON.parse(readFileSync("scripts/published.json","utf8"));
const shelves = JSON.parse(readFileSync("scripts/shelves.json","utf8"));
assert.equal(new Set(urls).size, catalog.length + shelves.length + 4);
assert.match(read("admin.html"),/name="robots" content="noindex"/);
assert.ok(!urls.includes(origin+"/admin"));
// Vercel clean URLs also apply to rewrite destinations for legacy and newly published slugs.
const { cleanUrls, rewrites } = JSON.parse(readFileSync("vercel.json", "utf8"));
for (const source of ["/anime/:slug", "/collection/:slug"]) {
  const fallback = rewrites.find(rule => rule.source === source)?.destination;
  assert.equal(fallback, cleanUrls ? "/shell" : "/shell.html", source);
}
assert.match(read("shell.html"), /name="robots" content="noindex"/);
for (const url of urls) {
  const path = new URL(url).pathname;
  const html = read(path === "/" ? "index.html" : path === "/resume" ? "resume/index.html" : path.slice(1)+".html");
  assert.ok(html.includes('rel="canonical" href="'+url+'"'),path);
  assert.match(html,/<title>[^<]+<\/title>/);
  assert.match(html,/<h1[ >]/);
  assert.match(html,/name="description" content="[^"]+"/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(schema.url,url);
  const { width, height } = await sharp("dist"+new URL(schema.image).pathname).metadata();
  assert.deepEqual([width, height], [1200, 630], path);
  for (const key of ["og:image","twitter:image"]) assert.ok(html.includes(key+'" content="'+schema.image+'"'),path);
  if (path !== "/resume") assert.ok(html.includes('data-route="'+path+'"'),path);
  if (schema.mainEntity?.["@type"] === "ItemList") {
    const links = [...html.matchAll(/data-show="([^"]+)"/g)].map(m=>origin+"/anime/"+m[1]);
    assert.deepEqual(schema.mainEntity.itemListElement.map(item=>item.url),links);
    for (const link of links) assert.ok(urls.includes(link),link);
  }
  for (const match of html.matchAll(/(\/anime\/responsive\/[a-z0-9-]+\.(?:avif|webp))/g)) {
    assert.ok(existsSync("dist"+match[1]),match[1]);
  }
}
console.log("Verified "+urls.length+" static public pages.");
