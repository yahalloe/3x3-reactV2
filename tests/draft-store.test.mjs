import { test } from "node:test";
import assert from "node:assert/strict";
import { DraftStore, draftKey } from "../src/lib/draftStore.ts";

/** A database with only the draft rules: one revision counter, and no saving over a newer draft. */
function database(rows = []) {
  const drafts = new Map(rows.map(row => [draftKey(row.entity, row.entity_id), { updated_at: "2026-12-01T00:00:00Z", ...row }]));
  let revision = 100, down = false;
  const check = () => { if (down) throw Error("offline"); };
  return {
    drafts, calls: [],
    fail(value) { down = value; },
    async list() { check(); return [...drafts.values()].map(row => structuredClone(row)); },
    async write(entity, id, payload, base_revision, expected) {
      this.calls.push(payload);
      await null;
      check();
      const key = draftKey(entity, id);
      if ((drafts.get(key)?.revision ?? 0) !== expected) throw Error("Draft changed in another tab.");
      drafts.set(key, { entity, entity_id: id, payload, base_revision, revision: ++revision, updated_at: "2026-12-31T00:00:00Z" });
      return revision;
    },
    async remove(entity, id, expected) {
      check();
      if (drafts.get(draftKey(entity, id))?.revision !== expected) throw Error("Draft changed in another tab.");
      drafts.delete(draftKey(entity, id));
    },
    explain: error => error.message,
  };
}
function browser(t, saved = {}) {
  const items = new Map(Object.entries(saved).map(([key, value]) => [key, JSON.stringify(value)]));
  globalThis.localStorage = new Proxy({
    getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key),
  }, { ownKeys: () => [...items.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  t.after(() => { delete globalThis.localStorage; });
  return items;
}
const hyouka = { payload: { title: "Hyouka", note: "" }, revision: 3 };
const store = api => new DraftStore("me", api, 5);
const settled = () => new Promise(resolve => setTimeout(resolve, 40));

test("typing saves once it pauses, and undoing every edit removes the draft", async t => {
  const items = browser(t), api = database(), drafts = store(api);
  await drafts.load();
  for (const note of ["G", "Go", "Good "]) drafts.edit("anime", "a", { title: "Hyouka", note }, hyouka);
  assert.equal(drafts.snapshot().drafts[0].state, "waiting");
  assert.equal(drafts.unsaved, true);
  assert.equal(items.size, 1, "a copy stays in the browser until the database has it");
  await settled();
  assert.deepEqual(api.calls, [{ title: "Hyouka", note: "Good " }]);
  assert.equal(drafts.snapshot().drafts[0].state, "saved");
  assert.equal(drafts.unsaved, false);
  assert.equal(items.size, 0);
  assert.equal(api.drafts.get("anime:a").base_revision, 3);
  // A space at the end of a title is not a change.
  drafts.edit("anime", "a", { title: "Hyouka ", note: "" }, hyouka);
  assert.deepEqual(drafts.snapshot().drafts, []);
  await settled();
  assert.equal(api.drafts.size, 0);
});

test("text typed during a save is saved next, never lost or sent out of order", async t => {
  browser(t);
  const api = database(), drafts = store(api);
  await drafts.load();
  drafts.edit("anime", "a", { title: "One" }, hyouka);
  const first = drafts.flush("anime:a");
  drafts.edit("anime", "a", { title: "Two" }, hyouka);
  assert.equal(await first, true);
  assert.equal(await drafts.flushAll(), true);
  assert.deepEqual(api.calls.map(payload => payload.title), ["One", "Two"]);
  assert.equal(api.drafts.get("anime:a").payload.title, "Two");
});

test("a failed save keeps the text and can be retried", async t => {
  const items = browser(t), api = database(), drafts = store(api);
  await drafts.load();
  api.fail(true);
  drafts.edit("anime", "a", { title: "Offline" }, hyouka);
  assert.equal(await drafts.flushAll(), false);
  assert.deepEqual([drafts.snapshot().drafts[0].state, drafts.snapshot().drafts[0].error], ["failed", "offline"]);
  assert.equal(items.size, 1);
  api.fail(false);
  assert.equal(await drafts.flushAll(), true);
  assert.equal(api.drafts.get("anime:a").payload.title, "Offline");
  // Discarding while offline must not pretend that it worked.
  api.fail(true);
  assert.equal(await drafts.discard("anime:a"), false);
  assert.equal(drafts.snapshot().drafts[0].payload.title, "Offline");
  api.fail(false);
  assert.equal(await drafts.discard("anime:a"), true);
  assert.equal(api.drafts.size, 0);
});

test("Retry keeps the text on screen when another device saved or published first", async t => {
  browser(t);
  const row = (title, revision) => ({ entity: "anime", entity_id: "a", payload: { title }, base_revision: 3, revision, updated_at: "" });
  const api = database([row("Saved", 7)]), drafts = store(api);
  await drafts.load();
  api.drafts.set("anime:a", row("From my phone", 60));
  drafts.edit("anime", "a", { title: "Laptop" }, hyouka);
  assert.equal(await drafts.flushAll(), false);
  assert.equal(api.drafts.get("anime:a").payload.title, "From my phone", "nothing is replaced without asking");
  assert.equal(await drafts.retry(), true);
  assert.equal(api.drafts.get("anime:a").payload.title, "Laptop");
  api.drafts.clear();
  drafts.edit("anime", "a", { title: "Laptop again" }, hyouka);
  assert.equal(await drafts.flushAll(), false);
  assert.equal(await drafts.retry(), true);
  assert.deepEqual([api.drafts.get("anime:a").payload.title, api.drafts.get("anime:a").base_revision], ["Laptop again", 3]);
});

test("a save that finishes while the drafts are read is not undone by the older answer", async t => {
  browser(t);
  const api = database([{ entity: "anime", entity_id: "a", payload: { title: "Old" }, base_revision: 3, revision: 7 }]), drafts = store(api);
  await drafts.load();
  drafts.edit("anime", "a", { title: "New" }, hyouka);
  const list = api.list.bind(api);
  api.list = async () => {
    const answer = await list();
    api.list = list;
    await drafts.flushAll();
    return answer;
  };
  await drafts.load();
  assert.equal(drafts.snapshot().drafts[0].payload.title, "New");
});

test("unsaved text comes back after a crash, unless a newer draft or a publication replaced it", async t => {
  const local = id => "archive:editor-draft:v1:me:anime:" + id;
  const copy = (title, revision, more = { unsaved: true }) => ({ payload: { title }, base_revision: 3, revision, ...more });
  const items = browser(t, {
    [local("typed")]: copy("Typed", 7), [local("new")]: copy("Never sent", 0), [local("newer")]: copy("Old", 4),
    // Copies from before drafts had one store were kept after saving too. Published ones must not return.
    [local("published")]: copy("Published", 9, {}), "archive:editor-draft:v1:other:anime:x": copy("Someone else", 0),
  });
  const row = (entity_id, title, revision) => ({ entity: "anime", entity_id, payload: { title }, base_revision: 3, revision });
  const api = database([row("typed", "Saved", 7), row("newer", "Newer", 8)]), drafts = store(api);
  await drafts.load();
  const titles = () => Object.fromEntries(drafts.snapshot().drafts.map(draft => [draft.id, draft.payload.title]));
  assert.deepEqual(titles(), { typed: "Typed", newer: "Newer", new: "Never sent" });
  await settled();
  assert.equal(api.drafts.get("anime:typed").payload.title, "Typed");
  assert.deepEqual([...items.keys()], ["archive:editor-draft:v1:other:anime:x"]);
});

test("reading the drafts again takes over saved ones and keeps unsaved text", async t => {
  browser(t);
  const row = (entity_id, title) => ({ entity: "anime", entity_id, payload: { title }, base_revision: 1, revision: 1 });
  const api = database([row("a", "A"), row("b", "B"), row("gone", "Gone")]), drafts = store(api);
  await drafts.load();
  drafts.edit("anime", "b", { title: "Typing" });
  api.drafts.set("anime:a", { ...row("a", "From my phone"), revision: 50 });
  api.drafts.delete("anime:gone");
  await drafts.load();
  assert.deepEqual(drafts.snapshot().drafts.map(draft => draft.payload.title).sort(), ["From my phone", "Typing"]);
  assert.equal(await drafts.flushAll(), true);
});

test("a new order stays in this browser until it is published or undone", async t => {
  const items = browser(t), drafts = store(database());
  drafts.arrange("romcom", ["b", "a", ...Array(7).fill(null)]);
  assert.deepEqual(store(database()).snapshot().orders.romcom.slice(0, 2), ["b", "a"]);
  drafts.arrange("romcom");
  assert.deepEqual(drafts.snapshot().orders, {});
  assert.equal(items.size, 0);
});
