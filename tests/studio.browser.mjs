/* global document, window, requestAnimationFrame, CanvasRenderingContext2D, Image */
// Dedicated preview process, temporary database and mocked catalog. No production writes.
import { test, before, after } from "node:test";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const port = 5189;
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

test("mobile editor imports, previews, publishes, hides and restores a show locally", async (t) => {
  const page = await phone(t);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const confirm = async (name) => page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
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
  await page.goto(url + "/admin");
  await page.getByText("Local preview", { exact: true }).first().waitFor();
  await button("Switch to dark theme").click();
  await button("+ Add show").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await page.getByPlaceholder("Start typing an anime title…").fill("Firefly");
  await page.getByRole("button", { name: /Select Firefly Test/ }).click();
  await page.getByLabel("Archive note", { exact: true }).fill("I loved the ending.");
  await page.getByText("Draft saved", { exact: true }).first().waitFor();
  await button("Artwork").click();
  await button("Increase vertical position").click();
  await button("Placement").click();
  await page.locator("#editor-anime form select").selectOption({ index: 4 });
  await button("Center, available").click();
  await button("Preview").click();
  await page.locator(".expanded").getByText("I loved the ending.").waitFor();
  await button("Publish show").click();
  await confirm("Publish show");
  await page.getByText(/Saved locally/).waitFor();
  await button("Unpublish").click();
  await confirm("Unpublish");
  await button("Publish show").waitFor();
  await button("Move to Trash").click();
  await confirm("Continue");
  await button("Drafts").click();
  await button("Restore unpublished").click();
  await confirm("Restore");
  await page.getByText(/Restored as unpublished/).waitFor();
  await button("Anime").click();
  await page.getByRole("button", { name: /Firefly Test.*Hidden/ }).waitFor();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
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

test("mobile library opens listed shows, preserves filters and publishes a note", async t => {
  const page = await phone(t, 360);
  const button = name => page.getByRole("button", {name,exact:true});
  await page.goto(url+"/admin");
  const search = page.getByLabel("Search your shows");
  await search.fill("hyou");
  const show = button("Edit Hyouka");
  await show.tap();
  await button("Change cover").tap();
  assert.equal(await button("Artwork").getAttribute("aria-pressed"),"true");
  await button("Details").tap();
  await page.getByRole("button",{name:"Details",exact:true,pressed:true}).waitFor();
  const note = page.getByRole("textbox",{name:"Archive note"});
  await note.fill("A second look at the classics club.");
  await page.getByText("Draft saved",{exact:true}).first().waitFor();
  await button("← All shows").tap();
  assert.equal(await search.inputValue(),"hyou");
  await button("Edit Hyouka Draft").tap();
  assert.equal(await note.inputValue(),"A second look at the classics club.");
  await button("Publish changes").tap();
  await page.getByRole("dialog").getByRole("button",{name:"Publish changes"}).tap();
  await page.getByText(/Saved locally/).waitFor();
  await button("← All shows").tap();
  await show.tap();
  assert.equal(await note.inputValue(),"A second look at the classics club.");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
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
  await page.getByRole("button",{name:"Preview",exact:true}).tap();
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

test("a full shelf can be rearranged by dragging, tapping and arrow keys", async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  t.after(() => page.close());
  page.setDefaultTimeout(6500);
  await page.route("https://**/*", route => route.abort());
  const button = name => page.getByRole("button", { name, exact: true });
  const board = page.getByRole("group", { name: "Arrange Romcom" });
  const order = () => board.locator(".arrange-tile").evaluateAll(tiles => tiles
    .map(tile => tile.getAttribute("aria-label").match(/^(.*), spot (\d)$/).slice(1))
    .sort((a, b) => a[1] - b[1]).map(([title]) => title));
  const shelf = () => page.locator(".library-shelf", { has: page.getByRole("heading", { name: /^Romcom/ }) })
    .locator(".library-posters .library-name").allInnerTexts();
  await page.goto(url + "/admin");
  await button("Rearrange Romcom").click();
  const start = await order();
  assert.equal(start.length, 9);
  assert.equal(await button("Save order").isDisabled(), true);

  // Drag the first show onto the third. The two trade places.
  const tile = name => board.getByRole("button", { name: new RegExp("^" + name.replace(/[^\w ]/g, ".") + ", spot") });
  const from = await tile(start[0]).boundingBox(), to = await tile(start[2]).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.waitForFunction(([label, x]) => Math.abs(document.querySelector(`[aria-label^="${label}"]`).getBoundingClientRect().x - x) < 1,
    [start[2] + ", spot", from.x]);
  await page.mouse.up();
  let expected = [start[2], start[1], start[0], ...start.slice(3)];
  assert.deepEqual(await order(), expected);

  // Tap one show, then another.
  await tile(start[3]).click();
  await tile(start[8]).click();
  expected = expected.map(title => title === start[3] ? start[8] : title === start[8] ? start[3] : title);
  assert.deepEqual(await order(), expected);
  assert.equal(await board.locator("[aria-pressed=true]").count(), 0);

  await tile(start[4]).press("ArrowDown");
  [expected[4], expected[7]] = [expected[7], expected[4]];
  assert.deepEqual(await order(), expected);

  await button("Save order").click();
  await page.getByText(/Saved locally/).waitFor();
  await button("Rearrange Romcom").waitFor();
  assert.deepEqual(await shelf(), expected);
  await page.reload();
  await button("Rearrange Romcom").waitFor();
  await page.waitForFunction(title => [...document.querySelectorAll(".library-shelf")]
    .find(shelf => shelf.querySelector("h3").textContent.startsWith("Romcom"))
    ?.querySelector(".library-name").textContent === title, expected[0]);
  assert.deepEqual(await shelf(), expected);
  await button("Rearrange Romcom").click();
  await board.getByRole("button").first().press("ArrowRight");
  await button("Cancel").click();
  assert.deepEqual(await shelf(), expected);
});

test("edits survive switching shows, Back and a refresh without waiting", async t => {
  const page = await phone(t);
  const button = name => page.getByRole("button", { name, exact: true });
  const note = page.getByRole("textbox", { name: "Archive note" });
  await page.goto(url + "/admin");
  await button("Edit Made in Abyss").tap();
  await page.waitForURL("**/admin?show=made-in-abyss");
  await note.fill("Typed just before leaving.");
  await page.goBack();
  await button("Edit Made in Abyss Draft").waitFor();
  await button("Edit Hunter x Hunter").tap();
  await page.getByRole("heading", { name: "Hunter x Hunter", exact: true }).waitFor();
  assert.notEqual(await note.inputValue(), "Typed just before leaving.");
  await page.goBack();
  await page.waitForURL(url + "/admin");

  // The draft opens by itself, also from its address in a new visit.
  await page.goto(url + "/admin?show=made-in-abyss");
  await page.getByText("Unpublished changes", { exact: true }).waitFor();
  assert.equal(await note.inputValue(), "Typed just before leaving.");
  await page.reload();
  await page.getByText("Unpublished changes", { exact: true }).waitFor();
  assert.equal(await note.inputValue(), "Typed just before leaving.");

  await button("Publish changes").tap();
  await page.getByText("Changing: Archive note.").waitFor();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).tap();
  await button("Discard changes").tap();
  await page.getByRole("dialog").getByRole("button", { name: "Discard" }).tap();
  await page.getByText("Published", { exact: true }).first().waitFor();
  assert.notEqual(await note.inputValue(), "Typed just before leaving.");
  await button("← All shows").tap();
  await button("Edit Made in Abyss").waitFor();
});

test("undoing an edit removes its draft, and unfinished shows stay in the library", async t => {
  const page = await phone(t);
  const button = name => page.getByRole("button", { name, exact: true });
  await page.goto(url + "/admin");
  await button("Edit Monogatari Series").tap();
  const title = page.getByRole("textbox", { name: "Title" });
  await title.fill("Monogatari");
  await page.getByText("Draft saved", { exact: true }).first().waitFor();
  await title.fill("Monogatari Series");
  await page.getByRole("form", { name: "Edit show" }).getByText("Edits save as you type.").waitFor();
  await button("← All shows").tap();
  await button("Edit Monogatari Series").waitFor();

  await page.getByRole("button", { name: /^Add a show to Music/ }).tap();
  await page.getByRole("button", { name: /^Music · Spot/ }).waitFor();
  await title.fill("Half an idea");
  await button("← All shows").tap();
  const draft = button("Edit Half an idea Draft");
  await draft.waitFor();
  await page.reload();
  await draft.tap();
  await page.getByText("Draft saved", { exact: true }).first().waitFor();
  assert.equal(await title.inputValue(), "Half an idea");
  await button("Discard draft").tap();
  await page.getByRole("dialog").getByRole("button", { name: "Discard" }).tap();
  await page.waitForURL(url + "/admin");
  await page.waitForFunction(() => !document.body.textContent.includes("Half an idea"));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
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
  await page.getByRole("button", { name: "Artwork", exact: true }).click();
  const card = page.getByRole("img", { name: "Hyouka card on a computer" });
  assert.equal(await crop(card), live);
  const box = await card.boundingBox();
  await page.mouse.move(box.x + 50, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 50, box.y + 90, { steps: 4 });
  await page.mouse.up();
  const [x, y] = (await crop(card)).split(" ").map(parseFloat);
  assert.equal(x, 50);
  assert.ok(y < parseFloat(live.split(" ")[1]), "dragging down reveals more of the top");
  await page.getByRole("button", { name: "Reset framing" }).click();
  assert.equal(await crop(card), live);
  await page.waitForTimeout(1200);
});
