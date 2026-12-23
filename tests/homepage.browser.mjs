/* global window */
// Run after npm run build. Exercise the prerender and production chunk boundaries.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

let server, browser, origin;
before(async () => {
  server = await preview({configFile:false, preview:{host:"127.0.0.1", port:5190}});
  origin = server.resolvedUrls.local[0];
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function board(t, width, deviceScaleFactor, path = "", scripts = true) {
  const page = await browser.newPage({
    viewport:{width, height:844}, deviceScaleFactor, javaScriptEnabled:scripts,
    serviceWorkers:"block", reducedMotion:"reduce",
  });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route("https://**/*", route => route.abort());
  await page.goto(origin + path);
  return page;
}

async function checkResolution(page) {
  const images = await page.locator(".grid img").evaluateAll(async imgs => Promise.all(imgs.map(async img => {
    img.loading = "eager";
    await img.decode();
    const widths = img.srcset.split(",").map(item => Number(item.match(/(\d+)w$/)[1]));
    const required = img.getBoundingClientRect().width * window.devicePixelRatio;
    return {
      expected: widths.find(w => w >= required) ?? widths.at(-1),
      actual: Number(img.currentSrc.match(/-(\d+)\.(?:avif|webp)$/)[1]),
    };
  })));
  assert.ok(images.length);
  for (const {expected,actual} of images) assert.equal(actual, expected);
}

test("prerender exposes real posters, dimensions and early priority without JavaScript", async t => {
  const page = await board(t, 412, 1.75, "", false);
  assert.equal(await page.locator('link[rel="stylesheet"]').count(), 0);
  assert.equal(await page.locator('link[rel="preload"][as="font"]').count(), 2);
  assert.equal(await page.locator('.grid source[media*="scripting"]').count(), 0);
  assert.equal(await page.locator(".grid img[width][height]").count(), 9);
  const fourth = page.locator(".grid img").nth(3);
  assert.equal(await fourth.getAttribute("fetchpriority"), "high");
  assert.equal(await fourth.getAttribute("loading"), "eager");
  await checkResolution(page);
});

for (const [width, scale, path] of [[390,2,""], [390,3,""], [1440,1,""], [390,2,"drama"], [900,1,"drama"], [1440,1,"drama"], [1440,1,"music"]]) {
  test('correct poster resolution at ' + width + 'px @' + scale + 'x /' + path, async t => {
    const page = await board(t,width,scale,path);
    await checkResolution(page);
    if (width === 390) {
      await page.locator("#layout").click();
      await page.waitForSelector(".grid:not(.compact)");
      await checkResolution(page);
    }
  });
}

test("sharing and detail code load on demand and shared images use full resolution", async t => {
  const page = await board(t, 390, 2);
  const requests = await page.evaluate(() => window.performance.getEntriesByType("resource").map(r=>r.name));
  assert.ok(!requests.some(name=>/\/(exportImage|AnimePage|jikan|Admin)-/.test(name)));
  const originals = await page.locator(".grid img").evaluateAll(imgs => imgs.map(img=>img.src));
  await page.locator("#open-share").click();
  await page.locator("dialog #preview").waitFor();
  const loaded = await page.evaluate(() => window.performance.getEntriesByType("resource").map(r=>r.name));
  assert.ok(originals.every(src=>loaded.includes(src)));
  await page.keyboard.press("Escape");
  await page.locator(".grid a").first().click();
  await page.locator("#show").waitFor();
  await page.reload();
  await page.locator("#show").waitFor();
});

test("a cached board can still open a detail and export a grid offline", async t => {
  const page = await browser.newPage({ viewport:{width:390,height:844}, reducedMotion:"reduce" });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  await page.goto(origin);
  await page.evaluate(() => window.navigator.serviceWorker.ready.then(() => true));
  await page.reload({waitUntil:"networkidle"});
  await page.context().setOffline(true);
  await page.locator("#open-share").click();
  await page.locator("dialog #preview").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".grid a").first().click();
  await page.locator("#show").waitFor();
});
