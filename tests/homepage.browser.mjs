/* global window, document, getComputedStyle, requestAnimationFrame, MutationObserver, localStorage */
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

async function checkResolution(page, selector = ".grid img") {
  const images = await page.locator(selector).evaluateAll(async imgs => Promise.all(imgs.map(async img => {
    img.loading = "eager";
    await img.decode();
    const widths = img.srcset.split(",").map(item => Number(item.match(/(\d+)w$/)[1]));
    // object-fit: cover draws artwork wider than its frame when the sides are cropped.
    const drawn = Math.max(img.offsetWidth, img.offsetHeight * img.getAttribute("width") / img.getAttribute("height"));
    // Browsers and rounding may settle for a size within a few percent of the drawn width.
    const required = drawn * window.devicePixelRatio * .95;
    return {
      required: Math.min(required, widths.at(-1)),
      // At most one step larger than needed keeps downloads small.
      limit: widths[widths.findIndex(w => w >= Math.min(required, widths.at(-1))) + 1] ?? widths.at(-1),
      actual: Number(img.currentSrc.match(/-(\d+)\.(?:avif|webp)$/)[1]),
    };
  })));
  assert.ok(images.length);
  for (const {required,limit,actual} of images) {
    assert.ok(actual >= required, actual + "px is too small for " + required);
    assert.ok(actual <= limit, actual + "px is more than " + limit);
  }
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

// The show carousel only lays out, and downloads, the posters near the selected one.
for (const [path, selector] of [["history",".past-art img[srcset]"], ["collections",".strip img"], ["anime/erased",".frame:not([aria-hidden=true]:not([style*=block])) img"]]) {
  for (const [width, scale] of [[390,2], [820,2], [1440,1], [1440,2]]) {
    test('sharp artwork at ' + width + 'px @' + scale + 'x /' + path, async t => {
      await checkResolution(await board(t,width,scale,path), selector);
    });
  }
}

test("sharing and detail code load on demand and shared images use full resolution", async t => {
  const page = await board(t, 390, 2);
  // The show page may follow once the board has loaded. It must never compete with the posters.
  const requests = await page.evaluate(() => {
    const { loadEventStart } = window.performance.getEntriesByType("navigation")[0];
    return window.performance.getEntriesByType("resource")
      .filter(r => r.startTime < loadEventStart || !/\/(AnimePage|jikan)-/.test(r.name)).map(r => r.name);
  });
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

async function visit(t, options, path = "", before) {
  const context = await browser.newContext({ viewport:{width:390, height:844}, serviceWorkers:"block", ...options });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route("https://**/*", route => route.abort());
  if (before) await page.addInitScript(before.run, before.with);
  await page.goto(origin + path);
  return page;
}

for (const width of [320, 390]) {
  test("the share pop-up fits a " + width + "px phone without overlapping buttons", async t => {
    const page = await visit(t, { viewport:{width, height:700}, isMobile:true, hasTouch:true });
    await page.locator("#open-share").tap();
    await page.locator("#download").waitFor();
    const { dialog, buttons } = await page.evaluate(() => {
      const box = e => { const { left, right, top, bottom } = e.getBoundingClientRect(); return { left, right, top, bottom }; };
      const dialog = document.querySelector("dialog");
      return { dialog: box(dialog), buttons: [...dialog.querySelectorAll(".actions > *")].map(box) };
    });
    assert.ok(Math.abs(dialog.left - (width - dialog.right)) < 1, "centered");
    assert.ok(dialog.left > 0);
    for (const [i, a] of buttons.entries()) {
      assert.ok(a.left > dialog.left && a.right < dialog.right);
      for (const b of buttons.slice(i + 1)) {
        assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, "buttons overlap");
      }
    }
  });
}

test("phones that can share files open their own share menu with the image", async t => {
  const page = await visit(t, { isMobile:true, hasTouch:true }, "", { run: () => {
    window.shared = [];
    navigator.canShare = ({ files }) => files?.length === 1;
    navigator.share = async data => { window.shared.push(data.files.map(f => [f.name, f.type, f.size > 10000])); };
  } });
  await page.locator("#open-share").tap();
  await page.locator("#share-image").tap();
  assert.deepEqual(await page.evaluate(() => window.shared), [[["yahallo-favorites.jpg", "image/jpeg", true]]]);
  await page.evaluate(() => {
    navigator.share = async () => { throw new DOMException("", "AbortError"); };
  });
  await page.locator("#share-image").tap();
  assert.equal(await page.locator("dialog [role=status]").textContent(), "");
});

const paper = { light:"rgb(255, 252, 247)", dark:"rgb(25, 26, 35)" };
for (const [device, saved, expected] of [["dark",null,"dark"], ["light","dark","dark"], ["dark","light","light"], ["light",null,"light"]]) {
  test("a " + device + " device with " + (saved ?? "no") + " saved theme is " + expected + " from the first frame", async t => {
    const page = await visit(t, { colorScheme:device }, "", { with:saved, run: saved => {
      if (saved) localStorage.setItem("archive.theme", saved);
      window.seen = new Set();
      requestAnimationFrame(function look() {
        const archive = document.querySelector(".archive");
        if (archive) window.seen.add(getComputedStyle(archive).backgroundColor);
        requestAnimationFrame(look);
      });
    } });
    const button = page.getByRole("button", { name:"Switch to " + (expected === "dark" ? "light" : "dark") + " theme" });
    await button.waitFor();
    assert.deepEqual(await page.evaluate(() => [...window.seen]), [paper[expected]]);
    assert.equal(await page.locator(".theme .icon:visible use").getAttribute("href"), "/archive-icons.svg#" + (expected === "dark" ? "sun" : "moon"));
    await button.click();
    await page.waitForFunction(expected => document.documentElement.dataset.theme !== expected, expected);
    const color = await page.locator('meta[name="theme-color"]').getAttribute("content");
    assert.equal(color, expected === "dark" ? "#fffcf7" : "#191a23");
  });
}

test("a return visit loads only the last collection", async t => {
  const context = await browser.newContext({ viewport:{width:390, height:844}, serviceWorkers:"block" });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route("https://**/*", route => route.abort());
  await page.goto(origin + "drama");
  await page.locator(".grid [data-show=erased]").waitFor();
  const posters = [];
  // The browser may ask for a few posters while it is still reading the page. Moving on cancels
  // them, so give them the delay of a real network.
  await page.route("**/responsive/**", async route => {
    await new Promise(resolve => setTimeout(resolve, 400));
    await route.continue().catch(() => {});
  });
  page.on("requestfinished", r => { if (r.url().includes("/responsive/")) posters.push(r.url()); });
  await page.goto(origin, { waitUntil:"networkidle" });
  assert.equal(new URL(page.url()).pathname, "/drama");
  assert.ok(posters.length > 0);
  assert.ok(!posters.some(url => /\/(hyouka|edgerunner|frieren)-/.test(url)), "favorites were downloaded too");
  // Choosing Favorites again has to survive a reload.
  await page.locator('.toolbar a[data-shelf="favorites"]').click();
  await page.locator(".grid [data-show=hyouka]").waitFor();
  await page.reload();
  await page.locator(".grid [data-show=hyouka]").waitFor();
  assert.equal(new URL(page.url()).pathname, "/");
});

test("opening a show moves its poster without a skeleton, and back again", async t => {
  const page = await visit(t, { hasTouch:true });
  await page.waitForFunction(() => performance.getEntriesByType("resource").some(r => /\/AnimePage-/.test(r.name)));
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    window.skeletons = 0;
    window.moves = 0;
    new MutationObserver(() => { window.skeletons += document.querySelectorAll(".skeleton").length; })
      .observe(document.body, { childList:true, subtree:true });
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = update => { window.moves++; return start(update); };
  });
  await page.locator('[data-show="hyouka"]').click();
  await page.locator("#show").waitFor();
  assert.equal(new URL(page.url()).pathname, "/anime/hyouka");
  // The board's poster stays visible until the larger one arrives.
  assert.equal(await page.evaluate(() => window.skeletons), 0);
  const unnamed = () => ![...document.querySelectorAll("*")].some(e => e.style?.viewTransitionName);
  await page.waitForFunction(unnamed);
  await page.locator(".back").click();
  await page.locator(".grid").waitFor();
  await page.waitForFunction(unnamed);
  assert.equal(new URL(page.url()).pathname, "/");
  assert.equal(await page.evaluate(() => window.moves), 2);
});

test("shuffle opens a carousel that is already spinning, slows down and lands on a show", async t => {
  const page = await visit(t, { hasTouch:true });
  await page.waitForLoadState("networkidle");
  const shuffle = async () => {
    await page.evaluate(() => {
      window.passed = [];
      window.opening = [];
      (function watch() {
        const show = document.querySelector("#show");
        if (show) {
          const dots = [...show.querySelectorAll(".dots button")].map(dot => Number(dot.style.getPropertyValue("--active")));
          if (window.opening.length < 6) window.opening.push(dots.join());
          const widest = dots.indexOf(Math.max(...dots));
          if (window.passed.at(-1) !== widest) window.passed.push(widest);
        }
        window.watching = requestAnimationFrame(watch);
      })();
    });
    await page.locator("#random").click();
    await page.locator("#show").waitFor();
  };
  await shuffle();
  const opened = new URL(page.url()).pathname;
  await page.waitForFunction(from => location.pathname !== from, opened);
  assert.ok(await page.evaluate(() => new Set(window.opening).size >= 5), "it moves from the first frame, without resting on a show");
  assert.ok(await page.evaluate(() => window.passed.length > 12), "at least a dozen posters pass by");
  const landed = await page.evaluate(() => ({
    title: document.querySelector("#show h1").textContent,
    dot: document.querySelector(".dots [aria-current]").title,
    hidden: document.querySelector("#show").classList.contains("spinning"),
    spin: window.history.state?.usr?.spin,
  }));
  assert.equal(landed.title, landed.dot);
  assert.equal(landed.hidden, false);
  assert.equal(landed.spin, undefined, "reloading does not spin again");
  await page.goBack();
  await page.locator(".grid").waitFor();

  // Any other movement takes over, and the text comes back.
  await page.evaluate(() => window.cancelAnimationFrame(window.watching));
  await shuffle();
  await page.waitForFunction(() => window.passed.length > 4);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => !document.querySelector("#show").classList.contains("spinning"));
  await page.waitForFunction(() => !window.history.state?.usr?.spin);
  const [title, dot] = await page.evaluate(() => [document.querySelector("#show h1").textContent, document.querySelector(".dots [aria-current]").title]);
  assert.equal(title, dot);
});

test("shuffle opens the show directly when motion is reduced", async t => {
  const page = await board(t, 390, 2);
  await page.locator("#random").click();
  await page.locator("#show").waitFor();
  const { pathname } = new URL(page.url());
  await page.waitForTimeout(600);
  assert.equal(new URL(page.url()).pathname, pathname);
  assert.equal(await page.locator("#show.spinning").count(), 0);
});

test("every title takes two lines of space, so the text below stays put", async t => {
  const page = await board(t, 1440, 1, "anime/hyouka");
  for (const width of [320, 390, 821, 1440]) {
    await page.setViewportSize({ width, height:844 });
    const heights = await page.evaluate(() => {
      const heading = document.querySelector(".show-text h1");
      const original = heading.textContent;
      const heights = ["Hyouka", "Rascal Does Not Dream of Bunny Girl Senpai", "Re:ZERO -Starting Life in Another World- Season 4"].map(title => {
        heading.firstChild.data = title;
        heading.style.setProperty("--length", title.length);
        return heading.offsetHeight;
      });
      heading.firstChild.data = original;
      return heights;
    });
    assert.equal(new Set(heights).size, 1, heights + " at " + width);
  }
});
