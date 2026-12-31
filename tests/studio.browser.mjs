/* global document, window, requestAnimationFrame, CanvasRenderingContext2D, Image */
// Dedicated preview process, temporary database and mocked catalog. No production writes.
import { test, before, after } from "node:test";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const port = Number(process.env.STUDIO_PORT ?? 5189);
const url = "http://127.0.0.1:" + port;
let server, browser;
before(async () => {
  server = spawn(process.execPath, ["scripts/studio/preview.mjs"], {
    env: { ...process.env, STUDIO_PORT: String(port) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve, reject) => {
    server.once("exit", () => reject(Error("Preview server stopped")));
    server.stdout.on("data", (chunk) => {
      if (String(chunk).includes(url + "/admin")) resolve();
    });
  });
  browser = await chromium.launch();
});
after(async () => {
  server?.kill();
  await browser?.close();
});

async function phone(t, width = 390) {
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  t.after(() => page.close());
  page.setDefaultTimeout(6500);
  await page.route("https://**/*", (route) => route.abort());
  return page;
}

test("a show can be added, published, hidden, trashed and restored on a phone", async (t) => {
  const page = await phone(t);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const menu = async (name) => { await button("More").tap(); await button(name).tap(); };
  const publish = async () => {
    await button("Publish").tap();
    await dialog.getByRole("button", { name: "Publish", exact: true }).tap();
    await page.getByText("Published in this preview").waitFor();
  };
  await page.route("https://graphql.anilist.co/", (route) =>
    route.fulfill({
      json: {
        data: {
          Page: {
            media: [
              {
                idMal: 99888,
                title: { english: "Firefly Test" },
                coverImage: { extraLarge: "/anime/hyouka.jpg" },
                description: "One summer.",
              },
            ],
          },
        },
      },
    }),
  );
  await page.goto(url + "/admin?shelf=music");
  await menu("Dark theme");
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await button("Add a show to spot 5").tap();
  await page.getByPlaceholder("Start typing an anime title…").fill("Firefly");
  await button("Select Firefly Test, anime").tap();
  await page.getByRole("textbox", { name: "Archive note" }).fill("I loved the ending.\nSpoiler: They meet.");
  await page.getByText("Draft saved", { exact: true }).waitFor();
  await button("Preview its page").tap();
  await dialog.getByText("I loved the ending.").waitFor();
  await dialog.getByText("Show spoiler").tap();
  await dialog.getByText("They meet.").waitFor();
  await button("Close preview").tap();
  await button("Close").tap();
  await page.waitForURL(url + "/admin?shelf=music");
  await button("Edit Firefly Test, new").waitFor();
  await publish();

  // Hiding is a change like any other: visitors see it once it is published.
  await button("Edit Firefly Test").tap();
  await page.getByRole("switch", { name: /Show on your site/ }).tap();
  await button("Close").tap();
  await publish();
  await button("Edit Firefly Test, hidden").tap();
  await button("Move to Trash").tap();
  await dialog.getByRole("button", { name: "Move to Trash" }).tap();
  await page.getByText(/^Moved to Trash/).waitFor();
  await button("Add a show to spot 5").waitFor();
  await menu("Drafts");
  await button("Restore Firefly Test").tap();
  await dialog.getByRole("button", { name: "Restore" }).tap();
  await page.getByText(/Firefly Test is back, hidden/).waitFor();
  await button("Music").tap();
  await button("Edit Firefly Test, hidden").waitFor();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["", "?tab=recovery", "?tab=site", "?tab=collections", "?show=hyouka"]) {
      await page.goto(url + "/admin" + path);
      await page.locator(".tile, .card").first().waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, path + " fits " + width);
    }
  }
});

test("the text and counter change with the dots while a finger is still down, including wraparound", async (t) => {
  const page = await phone(t);
  await page.goto(url + "/anime/hyouka");
  await page.waitForFunction(() => document.querySelector(".frame[aria-hidden=false]")?.style.transform);
  const client = await page.context().newCDPSession(page);
  const read = () => page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const widths = [...document.querySelectorAll(".dots button")]
        .map(dot => parseFloat(window.getComputedStyle(dot).getPropertyValue("--active")));
      const widest = widths.indexOf(Math.max(...widths));
      resolve({
        title: document.querySelector("article h1").textContent,
        dot: document.querySelectorAll(".dots button")[widest].title,
        position: document.querySelector(".position").textContent.trim(),
        expected: widest + 1 + " / " + widths.length,
      });
    }));
  }));
  const swipe = async (selector, dir, slug, title) => {
    const rect = await page.locator(selector).boundingBox();
    const y = rect.y + Math.min(60, rect.height / 2);
    const from = page.url();
    for (let i = 0; i <= 14; i++) {
      await client.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [{ x: 195 + dir * (90 - i * 13), y }],
      });
      const now = await read();
      assert.equal(now.title, now.dot, "the title matches the widest dot");
      assert.equal(now.position, now.expected, "the counter matches the widest dot");
    }
    assert.equal((await read()).title, title, "the text changed before release");
    assert.equal(page.url(), from, "the address waits for the swipe to settle");
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForURL(url + "/anime/" + slug);
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
  };
  await swipe("article", 1, "edgerunner", "Cyberpunk: Edgerunners");
  await swipe(".rail", -1, "hyouka", "Hyouka");
  await swipe("article", -1, "86-eighty-six", "86: Eighty-Six");
});

test("sharing uses full decoded poster pixels on high-density phones", async (t) => {
  const page = await phone(t);
  await page.goto(url);
  await page.waitForSelector("#collection .grid img");
  await page.evaluate(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    window.crops = [];
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      window.crops.push([image.src, ...args.slice(0, 4)]);
      return draw.call(this, image, ...args);
    };
  });
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.locator("dialog #preview").waitFor();
  const crops = await page.evaluate(async () =>
    Promise.all(
      window.crops.map(async ([url, x, y, w, h]) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return { w, h, side: Math.min(image.naturalWidth, image.naturalHeight), x, y };
      }),
    ),
  );
  assert.equal(crops.length, 9);
  for (const crop of crops) {
    assert.ok(Math.abs(crop.w - crop.side) < 1 && Math.abs(crop.h - crop.side) < 1);
  }
});

test("find jumps to a show, and one Publish button sends only the changes that are ticked", async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  t.after(() => page.close());
  page.setDefaultTimeout(6500);
  await page.route("https://**/*", route => route.abort());
  const button = name => page.getByRole("button", { name, exact: true });
  const note = page.getByRole("textbox", { name: "Archive note" });
  const review = page.getByRole("dialog");
  await page.goto(url + "/admin");
  await button("Edit Hyouka").waitFor();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("chuuni");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/admin?show=chuunibyou");
  await page.locator(".tabs [aria-current=page]", { hasText: "Romcom" }).waitFor();
  await note.fill("A dark flame of a show.");
  await page.keyboard.press("Escape");
  // The arrows change show once you are done typing.
  await page.keyboard.press("ArrowRight");
  await page.waitForURL("**/admin?show=the-dangers-in-my-heart");
  await page.keyboard.press("Escape");
  await page.waitForURL("**/admin?shelf=romcom");

  // The title and introduction are edited on the board itself.
  await page.getByRole("textbox", { name: "Shelf title" }).fill("Love");
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Shelf introduction" }).fill("Hearts, mostly.");
  await page.locator(".tabs").getByRole("button", { name: "Love", exact: true }).waitFor();
  await page.getByText("2 changes").waitFor();
  await button("Publish").click();
  await review.getByText("Archive note").waitFor();
  await review.getByText("Title, Introduction").waitFor();
  await review.getByRole("checkbox", { name: /^Love/ }).uncheck();
  await review.getByRole("button", { name: "Publish 1 of 2" }).click();
  await page.getByText("Published in this preview").waitFor();
  await page.getByText("1 change", { exact: true }).waitFor();

  const visitor = await browser.newPage();
  t.after(() => visitor.close());
  await visitor.goto(url + "/romcom");
  await visitor.getByRole("heading", { name: "Romcom 3×3" }).waitFor();
  await visitor.goto(url + "/anime/chuunibyou");
  await visitor.getByText("A dark flame of a show.").waitFor();

  // Typing the old words again leaves nothing to publish.
  await page.getByRole("textbox", { name: "Shelf title" }).fill("Romcom");
  await page.getByRole("textbox", { name: "Shelf introduction" }).fill("Peak shows from a peak watching era—funny, tender, and worth another episode.");
  await page.locator(".pill[data-state=clean]").waitFor({ state: "attached" });
});

async function observeSwitchTicks(page) {
  await page.addInitScript(() => {
    Object.defineProperty(window.HTMLInputElement.prototype, "switch", {value:false, configurable:true});
    window.ticks = 0;
    document.addEventListener("click", event => {
      if (event.target.matches("input[switch]")) window.ticks++;
    }, true);
  });
}

test("switching collection icons gives one tick per change on touch devices", async t => {
  const page = await phone(t);
  await observeSwitchTicks(page);
  await page.goto(url+"/romcom");
  const nav = page.getByRole("navigation", {name:"Select a collection"});
  const shelf = name => nav.getByRole("link", {name, exact:true});
  const ticks = () => page.evaluate(() => window.ticks);
  await shelf("Romcom").tap();
  assert.equal(await ticks(), 0);
  await shelf("Drama").tap();
  await page.waitForURL("**/drama");
  assert.equal(await ticks(), 1);
  await shelf("Drama").tap();
  assert.equal(await ticks(), 1);
  await shelf("Favorites").tap();
  await page.waitForURL(url + "/");
  assert.equal(await ticks(), 2);
  assert.equal(await page.locator("input[switch]").count(), 0);
  await page.emulateMedia({reducedMotion:"reduce"});
  await shelf("Music").tap();
  await page.waitForURL("**/music");
  assert.equal(await ticks(), 2);
});

test("touch feedback activates a switch only on interaction and respects reduced motion", async t => {
  const page = await phone(t);
  await observeSwitchTicks(page);
  await page.goto(url+"/admin");
  const show = page.getByRole("button", {name:"Edit Hyouka",exact:true});
  await show.waitFor();
  assert.equal(await page.evaluate(()=>window.ticks),0);
  await show.tap();
  assert.equal(await page.evaluate(()=>window.ticks),1);
  assert.equal(await page.locator("input[switch]").count(),0);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.getByRole("button",{name:"Close",exact:true}).tap();
  await page.waitForURL(url+"/admin");
  assert.equal(await page.evaluate(()=>window.ticks),1);
});

test("desktop cards reveal a faded archive note on hover and keyboard focus", async t => {
  const page = await browser.newPage({viewport:{width:1280,height:900}, reducedMotion:"reduce"});
  t.after(()=>page.close());
  await page.route("https://**/*", route=>route.abort());
  await page.goto(url+"/");
  const card = page.locator('[data-show="frieren"]');
  const note = card.locator(".card-teaser");
  await card.waitFor();
  const before = await card.boundingBox();
  assert.equal(await note.isVisible(),false);
  await card.hover();
  await note.waitFor();
  assert.match(await note.innerText(), /pout queen/);
  assert.equal(await card.locator(".card-caption").isVisible(),false);
  assert.equal(await note.evaluate(el=>window.getComputedStyle(el).maskImage),"none");
  assert.deepEqual(await card.boundingBox(),before);
  await page.mouse.move(0,0);
  await page.keyboard.press("Tab");
  await card.focus();
  await note.waitFor();
  await page.setViewportSize({width:390,height:800});
  assert.equal(await note.isVisible(),false);
});


test("only the final visible word fades when a desktop note exceeds two lines", async t => {
  const page = await browser.newPage({ reducedMotion:"reduce" });
  t.after(()=>page.close());
  await page.route("https://**/*", route=>route.abort());
  await page.goto(url+"/");
  const card = page.locator('[data-show="86-eighty-six"]');
  const note = card.locator(".card-teaser");
  for (const width of [1280, 850]) {
    await page.setViewportSize({width,height:900});
    await card.hover();
    await note.locator(".teaser-end").waitFor({timeout:3000});
    const result = await note.evaluate(el=>{
      const bottom = el.getBoundingClientRect().bottom;
      const words = [...el.querySelectorAll(".teaser-copy > span")];
      const visible = words.filter(word=>word.getBoundingClientRect().top < bottom);
      const faded = words.filter(word=>window.getComputedStyle(word).maskImage !== "none");
      return {
        lines: new Set(visible.map(word=>word.offsetTop)).size,
        cut: visible.length < words.length,
        lastOnly: faded.length===1 && faded[0]===visible.at(-1),
      };
    });
    assert.deepEqual(result,{lines:2,cut:true,lastOnly:true});
  }
  await page.setViewportSize({width:1440,height:900});
  const short = page.locator('[data-show="edgerunner"]');
  await short.hover();
  await short.locator(".card-teaser").waitFor();
  assert.equal(await short.locator(".teaser-end").count(),0);
});

test("collection icons fit without desktop scrollbars and stay accessible on phones", async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route("https://**/*", route => route.abort());
  await page.goto(url + "/");
  const nav = page.getByRole("navigation", { name: "Select a collection" });
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const sizes = await nav.evaluate(el => ({
      extraHeight: el.scrollHeight - el.clientHeight,
      extraWidth: el.scrollWidth - el.clientWidth,
      pageWidth: document.documentElement.scrollWidth,
    }));
    assert.equal(sizes.extraHeight, 0, "vertical overflow at " + width);
    assert.equal(sizes.pageWidth, width);
    if (width > 640) assert.equal(sizes.extraWidth, 0);
  }
  await nav.getByRole("link", {name:"Music"}).click();
  await page.waitForURL("**/music");
});

test("rapid poster swipes wrap, reverse and keep the poster, dot and URL together", async t => {
  const page = await phone(t);
  await page.goto(url + "/anime/86-eighty-six");
  const rail = page.locator(".rail");
  await page.waitForFunction(() => document.querySelector(".frame[aria-hidden=false]")?.style.transform);
  const client = await page.context().newCDPSession(page);
  const flick = async (dx, dy = 0) => {
    const box = await rail.boundingBox();
    for (let i = 0; i <= 4; i++) {
      await client.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [{x: box.x + box.width / 2 + dx * i / 4, y: box.y + box.height / 2 + dy * i / 4}],
      });
    }
    await client.send("Input.dispatchTouchEvent", {type:"touchEnd",touchPoints:[]});
  };
  async function check(slug, title) {
    await page.waitForFunction(() => !document.querySelector(".rail").matches(".gliding,.dragging"));
    await page.waitForTimeout(180);
    assert.equal(page.url(), url + "/anime/" + slug);
    assert.equal(await page.locator("article h1").innerText(), title);
    assert.equal(await page.locator(".dots [aria-current]").getAttribute("title"),title);
    const frame = await rail.locator('.frame[aria-hidden="false"]').boundingBox();
    const box = await rail.boundingBox();
    assert.ok(Math.abs(frame.x + frame.width/2 - box.x - box.width/2) < 2);
  }
  await flick(-145);
  await flick(-145);
  await check("edgerunner","Cyberpunk: Edgerunners");
  await flick(145);
  await flick(-145);
  await check("edgerunner","Cyberpunk: Edgerunners");
  await flick(145);
  await flick(145);
  await check("86-eighty-six","86: Eighty-Six");
  await page.locator(".next").tap();
  await page.locator(".next").tap();
  await check("edgerunner","Cyberpunk: Edgerunners");
  await page.locator(".previous").tap();
  await page.locator(".previous").tap();
  await check("86-eighty-six","86: Eighty-Six");
  await flick(-12);
  await check("86-eighty-six","86: Eighty-Six");
  await flick(-50,-130);
  await check("86-eighty-six","86: Eighty-Six");
  assert.ok(await page.evaluate(() => window.scrollY > 0));
});

test("the dot follows the finger during a swipe, before it is released", async t => {
  const page = await phone(t);
  await page.goto(url + "/anime/86-eighty-six");
  const rail = page.locator(".rail");
  await page.waitForFunction(() => document.querySelector(".frame[aria-hidden=false]")?.style.transform);
  const client = await page.context().newCDPSession(page);
  const box = await rail.boundingBox();
  const touch = (type, dx) => client.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: type === "touchEnd" ? [] : [{x: box.x + box.width / 2 + dx, y: box.y + box.height / 2}],
  });
  const current = () => page.locator(".dots button").evaluateAll(dots => dots.findIndex(dot => dot.hasAttribute("aria-current")));
  const read = home => page.evaluate(home => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector(".rail");
      const frame = el.querySelectorAll(".frame")[home].getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      const step = frame.width + parseFloat(window.getComputedStyle(el).columnGap);
      const buttons = [...document.querySelectorAll(".dots button")];
      const widths = buttons.map(dot => 7 + 14 * parseFloat(window.getComputedStyle(dot).getPropertyValue("--active")));
      resolve({
        moved: (rect.x + rect.width / 2 - frame.x - frame.width / 2) / step,
        from: widths[home],
        to: widths[(home + 1) % widths.length],
        before: widths.at(home - 1),
      });
    }));
  }), home);
  const home = await current();
  const start = await read(home);
  assert.deepEqual([start.from, start.to, start.before], [21, 7, 7]);
  await touch("touchStart", 0);
  await touch("touchMove", -20);
  for (const dx of [-80, -160]) {
    await touch("touchMove", dx);
    const now = await read(home);
    const share = now.moved - start.moved;
    assert.ok(share > 0.1, "the poster moves with the finger");
    assert.ok(Math.abs(now.to - 7 - 14 * share) < 0.2, "the next dot grows with the poster");
    assert.ok(Math.abs(now.from - 21 + 14 * share) < 0.2, "the current dot shrinks with it");
    assert.equal(now.before, 7);
  }
  await touch("touchEnd");
  await page.waitForURL(url + "/anime/hyouka");
  await page.waitForTimeout(180);
  const end = await read(await current());
  assert.deepEqual([end.from, end.to, end.before], [21, 7, 7]);
});

test("desktop trackpad, drag and arrows move one smooth step at a time", async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.route("https://**/*", route => route.abort());
  await page.goto(url + "/anime/hyouka");
  await page.waitForFunction(() => document.querySelector(".frame[aria-hidden=false]")?.style.transform);
  const box = await page.locator(".rail").boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  const lands = async (slug, title) => {
    await page.waitForURL(url + "/anime/" + slug);
    await page.waitForTimeout(300);
    assert.equal(page.url(), url + "/anime/" + slug);
    assert.equal(await page.locator(".dots [aria-current]").getAttribute("title"), title);
    assert.equal(await page.locator("article h1").innerText(), title);
    const frame = await page.locator(".frame[aria-hidden=false]").boundingBox();
    assert.ok(Math.abs(frame.x + frame.width / 2 - x) < 0.5, "the poster rests in the center");
  };
  // The fingers lift after a few events and the system sends fading momentum.
  const swipe = async sign => {
    for (let i = 0; i < 45; i++) {
      await page.mouse.wheel(sign * (i < 12 ? 18 : Math.max(1, 18 * 0.87 ** (i - 11))), 0);
      await page.waitForTimeout(10);
    }
  };
  await page.evaluate(() => {
    window.places = [];
    (function watch() {
      window.places.push(document.querySelector(".frame").getBoundingClientRect().x);
      requestAnimationFrame(watch);
    })();
  });
  await swipe(1);
  await lands("edgerunner", "Cyberpunk: Edgerunners");
  const fractional = await page.evaluate(() => {
    const moves = window.places.slice(1).map((x, i) => x - window.places[i]).filter(Boolean);
    return moves.filter(move => Math.abs(move - Math.round(move)) > 0.02).length / moves.length;
  });
  assert.ok(fractional > 0.5, "posters are not rounded to whole pixels while moving");
  await swipe(-1);
  await lands("hyouka", "Hyouka");
  await swipe(-1);
  await lands("86-eighty-six", "86: Eighty-Six");
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x - i * 20, y);
  await page.mouse.up();
  await lands("hyouka", "Hyouka");
  for (const key of ["ArrowRight", "ArrowLeft", "ArrowRight"]) await page.keyboard.press(key);
  await lands("edgerunner", "Cyberpunk: Edgerunners");
});

test("wheel down goes to the previous show and wheel up goes to the next", async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 650 } });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.route("https://**/*", route => route.abort());
  await page.goto(url + "/anime/frieren");
  await page.locator(".rail").hover();
  await page.mouse.wheel(0, 120);
  await page.waitForURL(url + "/anime/edgerunner");
  await page.getByRole("button", { name: /^Next show, Frieren/ }).waitFor();
  await page.mouse.wheel(0, -120);
  await page.waitForURL(url + "/anime/frieren");
  await page.getByRole("button", { name: /^Previous show, Cyberpunk/ }).waitFor();
  await page.keyboard.press("ArrowLeft");
  await page.waitForURL(url + "/anime/edgerunner");
  await page.mouse.move(10, 200);
  await page.mouse.wheel(0, 200);
  await page.waitForFunction(() => window.scrollY > 0);
  assert.equal(page.url(), url + "/anime/edgerunner");
});

const boardOrder = page => page.getByRole("group", { name: /3×3$/ }).locator(".tile").evaluateAll(tiles => tiles
  .map(tile => [Number(tile.dataset.spot), tile.querySelector(".tile-name").textContent]).sort((a, b) => a[0] - b[0]).map(([, title]) => title));
const swap = (list, a, b) => list.map((item, index) => list[index === a ? b : index === b ? a : index]);

test("posters can be dragged at any time, and the new order goes live with Publish", async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  t.after(() => page.close());
  page.setDefaultTimeout(6500);
  await page.route("https://**/*", route => route.abort());
  const button = name => page.getByRole("button", { name, exact: true });
  const middle = async spot => {
    const box = await page.locator(`[data-spot="${spot}"]`).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const visitorOrder = async () => {
    const visitor = await browser.newPage();
    await visitor.goto(url + "/drama");
    await visitor.waitForLoadState("networkidle");
    const names = await visitor.locator("#collection .grid .name").allInnerTexts();
    await visitor.close();
    return names;
  };
  await page.goto(url + "/admin?shelf=drama");
  await page.locator(".tile-empty:enabled").first().waitFor();
  await page.waitForTimeout(700);
  const start = await boardOrder(page), live = await visitorOrder();

  // The first show and the third trade places. The third already slides over during the drag.
  const from = await middle(0), to = await middle(2);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.waitForFunction(([title, x]) => {
    const box = [...document.querySelectorAll(".tile")].find(tile => tile.textContent.includes(title)).getBoundingClientRect();
    return Math.abs(box.x + box.width / 2 - x) < 1;
  }, [start[2], from[0]]);
  await page.mouse.up();
  let expected = swap(start, 0, 2);
  assert.deepEqual(await boardOrder(page), expected);
  assert.equal(page.url(), url + "/admin?shelf=drama", "dropping a poster does not open it");

  // Escape puts a poster back.
  await page.waitForTimeout(450);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 5 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  assert.deepEqual(await boardOrder(page), expected);

  // Arrow keys move the focus, and Shift moves the show.
  await page.locator('[data-spot="4"]').focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.spot), "5");
  await page.keyboard.press("Shift+ArrowUp");
  expected = swap(expected, 5, 2);
  assert.deepEqual(await boardOrder(page), expected);
  await page.keyboard.press("ArrowLeft");

  // The order waits in this browser, and visitors keep seeing the old one until it is published.
  await page.reload();
  await page.locator(".tile-empty:enabled").first().waitFor();
  assert.deepEqual(await boardOrder(page), expected);
  assert.deepEqual(await visitorOrder(), live);
  await button("Publish").click();
  await page.getByRole("dialog").getByText("3 shows move").waitFor();
  await page.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByText("Published in this preview").waitFor();
  assert.deepEqual(await boardOrder(page), expected);
  assert.deepEqual(await visitorOrder(), expected.filter(name => name.trim()));

  // Dragging back, or choosing Undo, leaves nothing to publish.
  await page.locator('[data-spot="0"]').press("Shift+ArrowRight");
  await button("Publish").click();
  await button("Undo Drama order").click();
  await page.waitForFunction(() => document.querySelector(".pill").dataset.state !== "dirty");
  await page.keyboard.press("Escape");
  assert.deepEqual(await boardOrder(page), expected);
});

test("on a phone, holding a poster picks it up and swiping over it still scrolls", async t => {
  const page = await phone(t);
  await page.goto(url + "/admin");
  await page.getByRole("button", { name: "Edit Hyouka", exact: true }).waitFor();
  await page.waitForTimeout(700);
  const client = await page.context().newCDPSession(page);
  const touch = (type, x, y) => client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const box = async spot => page.locator(`[data-spot="${spot}"]`).boundingBox();
  const start = await boardOrder(page);
  let from = await box(4);
  await touch("touchStart", from.x + 50, from.y + 60);
  for (let i = 1; i <= 8; i++) await touch("touchMove", from.x + 50, from.y + 60 - i * 25);
  await touch("touchEnd");
  await page.waitForFunction(() => window.scrollY > 30);
  assert.deepEqual(await boardOrder(page), start);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(300);

  from = await box(0);
  const to = await box(4);
  await touch("touchStart", from.x + 50, from.y + 60);
  await page.locator(".tile[data-held]").waitFor();
  for (let i = 1; i <= 8; i++) await touch("touchMove", from.x + 50 + (to.x - from.x) * i / 8, from.y + 60 + (to.y - from.y) * i / 8);
  await page.waitForTimeout(80);
  await touch("touchEnd");
  assert.deepEqual(await boardOrder(page), swap(start, 0, 4));
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  assert.equal(page.url(), url + "/admin");

  // The panel comes up as a sheet, and pulling it down closes it.
  await page.getByRole("button", { name: "Edit Frieren: Beyond Journey's End", exact: true }).tap();
  await page.waitForTimeout(700);
  const sheet = await page.locator(".sheet").boundingBox();
  assert.ok(sheet.y > 90 && Math.abs(sheet.y + sheet.height - 844) < 1, "the board stays in view above the sheet");
  await touch("touchStart", 195, sheet.y + 12);
  for (let i = 1; i <= 6; i++) await touch("touchMove", 195, sheet.y + 12 + i * 30);
  await touch("touchEnd");
  await page.waitForURL(url + "/admin");
});

test("edits survive switching shows, Back and a refresh without waiting", async t => {
  const page = await phone(t);
  const button = name => page.getByRole("button", { name, exact: true });
  const note = page.getByRole("textbox", { name: "Archive note" });
  const typed = "Typed just before leaving.";
  await page.goto(url + "/admin");
  await button("Edit Made in Abyss").tap();
  await page.waitForURL("**/admin?show=made-in-abyss");
  await note.fill(typed);
  await page.goBack();
  await button("Edit Made in Abyss, draft").waitFor();
  await button("Edit Hunter x Hunter").tap();
  await page.waitForFunction(() => document.querySelector("textarea[name=title]")?.value === "Hunter x Hunter");
  assert.notEqual(await note.inputValue(), typed);
  // Moving on opens an untouched show too.
  await button("Next show").tap();
  await page.waitForFunction(() => document.querySelector("textarea[name=title]").value !== "Hunter x Hunter");
  assert.notEqual(await note.inputValue(), typed);
  await page.goBack();
  await page.waitForURL(url + "/admin");

  // The draft opens by itself, also from its address in a new visit.
  await page.goto(url + "/admin?show=made-in-abyss");
  await page.getByText("Draft saved", { exact: true }).waitFor();
  assert.equal(await note.inputValue(), typed);

  // Even without a connection, the last words are still there after a refresh.
  await page.route("**/rest/v1/rpc/**", route => route.abort());
  await note.fill(typed + " And after.");
  await page.getByText("Not saved", { exact: true }).waitFor();
  page.once("dialog", leaving => leaving.accept());
  await page.unroute("**/rest/v1/rpc/**");
  await page.reload();
  await page.getByText("Draft saved", { exact: true }).waitFor();
  assert.equal(await note.inputValue(), typed + " And after.");

  await button("Discard changes").tap();
  await page.getByRole("dialog").getByRole("button", { name: "Discard" }).tap();
  await page.getByText("On your site", { exact: true }).waitFor();
  assert.notEqual(await note.inputValue(), typed);
  await button("Close").tap();
  await button("Edit Made in Abyss").waitFor();
});

test("a show started by hand stays on the board, says what it needs, and vanishes when it is left empty", async t => {
  const page = await phone(t);
  const button = name => page.getByRole("button", { name, exact: true });
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  await page.goto(url + "/admin?shelf=music");
  await button("Add a show to spot 7").tap();
  await button("Fill it in by hand").tap();
  await title.waitFor();
  await button("Close").tap();
  await button("Add a show to spot 7").tap();
  await button("Fill it in by hand").tap();
  await title.fill("Half an idea");
  await page.getByText("It needs artwork.").waitFor();
  await page.getByText("Draft saved", { exact: true }).waitFor();
  await page.reload();
  await page.getByText("Draft saved", { exact: true }).waitFor();
  assert.equal(await title.inputValue(), "Half an idea");
  await button("Close").tap();
  await button("Edit Half an idea, new").waitFor();

  // It cannot go live by accident, and the list leads back to what is missing.
  await button("Publish").tap();
  const review = page.getByRole("dialog");
  assert.equal(await review.getByRole("checkbox", { name: /^Half an idea/ }).isDisabled(), true);
  await button("Choose artwork: Half an idea").tap();
  await page.waitForURL("**/admin?show=*");
  await button("Delete this draft").tap();
  await review.getByRole("button", { name: "Delete" }).tap();
  await button("Add a show to spot 7").waitFor();
  await page.waitForFunction(() => !document.body.textContent.includes("Half an idea"));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
});

test("a new collection gets its web address, a tab once published, and shows from other shelves", async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  t.after(() => page.close());
  page.setDefaultTimeout(6500);
  await page.route("https://**/*", route => route.abort());
  const button = name => page.getByRole("button", { name, exact: true });
  const tab = page.locator(".tabs").getByRole("button", { name: "Cozy", exact: true });
  const publish = async () => {
    await button("Publish").click();
    await page.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
    await page.getByText("Published in this preview").waitFor();
  };
  await page.goto(url + "/admin?tab=collections");
  await button("New collection").click();
  await page.getByRole("textbox", { name: "Title" }).fill("Cozy");
  assert.equal(await page.getByRole("textbox", { name: "Web address" }).inputValue(), "cozy");
  await page.getByRole("switch", { name: /Show this collection/ }).click();
  await publish();
  await tab.click();
  await page.waitForURL("**/admin?shelf=cozy");

  await page.goto(url + "/admin?show=erased");
  await page.locator("[data-field=shelf]").getByRole("button", { name: "Cozy" }).click();
  await page.locator(".tabs [aria-current=page]", { hasText: "Cozy" }).waitFor();
  await publish();
  const visitor = await browser.newPage();
  t.after(() => visitor.close());
  await visitor.goto(url + "/collection/cozy");
  await visitor.locator("#collection .grid .name", { hasText: "Erased" }).waitFor();
});

test("framing shows the crop visitors see and follows a drag", async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  t.after(() => page.close());
  page.setDefaultTimeout(6500);
  await page.route("https://**/*", route => route.abort());
  await page.goto(url + "/");
  const crop = locator => locator.evaluate(image => window.getComputedStyle(image).objectPosition);
  const live = await crop(page.locator('[data-show="hyouka"] img'));
  await page.goto(url + "/admin?show=hyouka");
  const card = page.getByRole("img", { name: "Hyouka card on a computer" });
  const tile = page.locator(".tile", { hasText: "Hyouka" }).locator("img");
  assert.equal(await crop(card), live);
  await page.waitForTimeout(600);
  const box = await card.boundingBox();
  await page.mouse.move(box.x + 50, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 50, box.y + 90, { steps: 4 });
  await page.mouse.up();
  const [x, y] = (await crop(card)).split(" ").map(parseFloat);
  assert.equal(x, 50);
  assert.ok(y < parseFloat(live.split(" ")[1]), "dragging down reveals more of the top");
  assert.equal(await crop(tile), await crop(card), "the board follows");
  await page.locator(".frame").press("ArrowDown");
  assert.equal(await crop(card), `50% ${y + 5}%`);
  assert.equal(page.url(), url + "/admin?show=hyouka", "arrow keys on the picture do not change show");
  await page.getByRole("button", { name: "Reset framing" }).click();
  assert.equal(await crop(card), live);
  await page.locator(".pill[data-state=clean]").waitFor({ state: "attached" });
});
