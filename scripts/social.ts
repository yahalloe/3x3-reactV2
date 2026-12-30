import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { boardPositions } from "../src/lib/adminModel";
import catalog from "./published.json";
import settings from "./settings.json";
import { boardCard, showCard } from "./cards";
import { preferredCover, preferredPortrait } from "../src/lib/covers";
import { framing } from "../src/lib/framing";
import { boardTitle } from "../src/lib/archiveLabels";
import { responsivePoster } from "../src/lib/responsive";

import {origin,pageMetadata} from "../src/lib/pageMetadata";
const escape = (s: string) => s.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
import shelves from "./shelves.json";
import { collectionPath } from "../src/lib/publicNavigation";


// Social crawlers need static HTML. Keep the same SPA entry for human visitors.
export async function socialPages(dir: string, render:(path:string)=>string) {
  const template = await readFile(join(dir,"index.html"), "utf8");
  // Keep the first board self-contained. Other routes share the cacheable stylesheet.
  const sheet = template.match(/<link rel="stylesheet"[^>]*href="(\/assets\/index-[^"]+\.css)"[^>]*>/);
  if (!sheet) throw Error("Missing public stylesheet");
  const css = await readFile(join(dir, sheet[1]), "utf8");
  const others = shelves.map(({slug}) => collectionPath(slug)).filter(path => path !== "/");
  const home = template.replace(sheet[0], () => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/dm-sans.woff2">
    <link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/fraunces.woff2">
    <style>${css}</style>`)
    // Go straight to the last collection, before the browser requests posters from this one.
    // main.tsx still restores collections that are newer than this build.
    .replace("<head>", () => `<head>
    <script>
      (function () {
        if (location.pathname !== "/" || location.search || location.hash) return;
        try {
          var last = JSON.parse(localStorage.getItem("archive.position.v1")).shelf;
          var path = ${JSON.stringify(others)}.find(function (path) { return path.split("/").pop() === last; });
          if (path) location.replace(path);
        } catch (error) { /* Nothing saved. */ }
      })();
    </script>`);
  const social = join(dir,"social");
  await mkdir(social, {recursive:true});
  const paths = new Set<string>();
  await mkdir(join(dir,"collection"),{recursive:true});
  await mkdir(join(dir,"anime"),{recursive:true});
  const page = async (path:string) => {
    if (paths.has(path)) throw Error("Duplicate path "+path);
    paths.add(path);
    const resume = path==="/resume";
    const source = resume ? await readFile(join(dir,"resume/index.html"),"utf8") : path === "/" ? home : template;
    const schema = pageMetadata(path);
    if (!schema) throw Error("Missing metadata for "+path);
    const url = schema.url;
    const name = escape(schema.name);
    const description = escape(schema.description);
    const html = source.replace(/<title>.*?<\/title>/, () => `<title>${name}</title>
    <script type="application/ld+json">${JSON.stringify(schema).replaceAll("<","\\u003c")}</script>
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${name}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${schema.image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${name}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${schema.image}" />`)
      .replace(/<meta name="description" [^>]+>/, () => `<meta name="description" content="${description}" />`);
    const body = resume ? html : html.replace(/<div id="root">[\s\S]*?<\/div>\s*<\/div>/,
      () => '<div id="root" data-route="'+path+'">'+render(path)+'</div>');
    await writeFile(join(dir,resume ? "resume/index.html" : path === "/" ? "index.html" : path.slice(1)+".html"),body);
  };
  for (const {slug,title} of shelves) {
    if (!/^[a-z0-9-]+$/.test(slug)) throw Error("Invalid shelf slug");
    const items = catalog.filter(a=>a.collectionSlug===slug).sort((a,b)=>a.sortOrder-b.sortOrder);
    const { slots, overflow } = boardPositions(items);
    const tiles = [];
    for (const a of [...slots, ...overflow]) {
      if (!a) continue;
      if (!/^[a-z0-9-]+$/.test(a.slug)) throw Error("Invalid anime slug");
      const poster = responsivePoster(preferredCover(a.slug,a.cardImageUrl,a.artworkLocked) || a.cardImageUrl);
      if (!poster) throw Error("Prepare posters for " + a.slug);
      const portrait = responsivePoster(preferredPortrait(a.slug,a.detailImageUrl || a.cardImageUrl,a.artworkLocked) || a.detailImageUrl) ?? poster;
      await (await showCard("public" + portrait.src, a.title, a)).toFile(join(social,a.slug+".jpg"));
      await page("/anime/"+a.slug);
      tiles.push({ image: "public" + poster.src, ...framing(a) });
    }
    const card = await boardCard(boardTitle({ slug, title }, settings.homeTitle), tiles);
    await card.toFile(join(social,"grid-"+slug+".jpg"));
    await page(collectionPath(slug));
  }
  for (const path of ["/collections","/history","/about","/resume"]) await page(path);
  await writeFile(join(dir,"shell.html"),template.replace("<head>",'<head><meta name="robots" content="noindex">'));
  await writeFile(join(dir,"404.html"),template.replace("<head>",'<head><meta name="robots" content="noindex">').replace(/<div id="root">[\s\S]*?<\/div>\s*<\/div>/,()=>'<div id="root">'+render("/404")+'</div>'));
  await writeFile(join(dir,"admin.html"),template.replace("<title>Yahallo’s 3×3 Anime Archive</title>",'<meta name="robots" content="noindex"><title>Editor · Yahallo</title>'));
  await writeFile(join(dir,"robots.txt"),"User-agent: *\nAllow: /\nSitemap: "+origin+"/sitemap.xml\n");
  await writeFile(join(dir,"sitemap.xml"),'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
    [...paths].map(path=>'<url><loc>'+origin+path+'</loc></url>').join("\n")+'</urlset>');
}
