import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createArchive } from "../scripts/studio/database.mjs";
import { publishChanges, orderKey } from "../src/lib/publishChanges.ts";
import { editedShows, editedShelves, editedSettings, listChanges, shelfLayout, spotIds } from "../src/lib/studioModel.ts";

// The real database functions, so the order of the requests is tested against the real rules.
const user = "00000000-0000-0000-0000-000000000001";
const uuid = n => "00000000-0000-0000-0001-" + String(n).padStart(12, "0");
let db;
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const api = {
  spots: async () => (await rows("select id,collection_id,sort_order,revision from anime where deleted_at is null"))
    .map(row => ({ id: row.id, collectionId: row.collection_id, sortOrder: row.sort_order, revision: row.revision })),
  write: async (...args) => (await rows("select save_editor_draft($1,$2,$3,$4,$5) as value", args))[0].value,
  publish: async (...args) => (await rows("select publish_editor_draft($1,$2,$3) as value", args))[0].value,
  arrange: async (shelf, moves) => { await rows("select arrange_shelf($1,$2)", [shelf, JSON.stringify(moves)]); },
  explain: error => error.message,
};
before(async () => {
  db = await createArchive();
  await db.exec(`insert into auth.users values('${user}'); insert into content_admins(user_id) values('${user}');
    select set_config('request.jwt.claim.sub','${user}',false);`);
});
after(() => db.close());
/** Two shelves: `one` is full with a0 to a8, and `two` has b0 to b7 with its last spot free. */
let one, two, ids;
beforeEach(async () => {
  await db.exec("reset role; truncate anime, collections, editor_drafts, content_revisions");
  [one, two] = [uuid(1), uuid(2)];
  await rows("insert into collections(id,slug,title,cover_image_url,sort_order,is_published) values ($1,'one','One','',1,true),($2,'two','Two','',2,true)", [one, two]);
  ids = {};
  for (const [shelf, letter, count] of [[one, "a", 9], [two, "b", 8]]) for (let spot = 0; spot < count; spot++) {
    ids[letter + spot] = uuid((letter === "a" ? 100 : 200) + spot);
    await rows("insert into anime(id,collection_id,slug,title,card_image_url,detail_image_url,sort_order,is_published) values ($1,$2,$3,$3,'/a.jpg','/a.jpg',$4,true)",
      [ids[letter + spot], shelf, letter + spot, spot]);
  }
  await db.exec("set role authenticated");
});
const draft = async (id, payload, base = 1) => {
  const revision = await api.write("anime", id, payload, base, 0);
  return { key: "anime:" + id, entity: "anime", id, payload, base, revision, state: "saved", error: "", updated: "" };
};
const shelf = async id => {
  const spots = Array(9).fill(null);
  for (const row of await rows("select slug,sort_order from anime where collection_id=$1 and deleted_at is null", [id])) spots[row.sort_order] = row.slug;
  return spots;
};
const layout = names => names.map(name => name && ids[name]);

test("shows can trade shelves through one free spot, in whatever order they were edited", async () => {
  // a4 takes the free spot of two, and b2 takes the spot that a4 leaves behind.
  const incoming = await draft(ids.b2, { collection_id: one, sort_order: 4 });
  const leaving = await draft(ids.a4, { collection_id: two, sort_order: 8 });
  const layouts = { [one]: layout(["a0", "a1", "a2", "a3", "b2", "a5", "a6", "a7", "a8"]), [two]: layout(["b0", "b1", null, "b3", "b4", "b5", "b6", "b7", "a4"]) };
  assert.deepEqual([...await publishChanges([incoming, leaving], layouts, [], api)], []);
  assert.deepEqual(await shelf(one), ["a0", "a1", "a2", "a3", "b2", "a5", "a6", "a7", "a8"]);
  assert.deepEqual(await shelf(two), ["b0", "b1", null, "b3", "b4", "b5", "b6", "b7", "a4"]);
});

test("a new order, an edited show and a new show go out together", async () => {
  const wanted = ["b7", "b1", "new", "b3", "b4", "b5", "b6", "b0", "b2"];
  ids.new = uuid(300);
  const added = await draft(ids.new, { collection_id: two, sort_order: 8, slug: "new", title: "new ", card_image_url: "/a.jpg", detail_image_url: "/a.jpg",
    synopsis: "", editor_note: "", streaming_providers: [], is_published: false }, 0);
  const edited = await draft(ids.b0, { title: "Edited", sort_order: 0, collection_id: two });
  assert.deepEqual([...await publishChanges([added, edited], { [two]: layout(wanted) }, [two], api)], []);
  assert.deepEqual(await shelf(two), wanted);
  assert.equal((await rows("select title from anime where slug='b0'"))[0].title, "Edited");
  assert.deepEqual(await rows("select title,is_published from anime where slug='new'"), [{ title: "new", is_published: true }], "publishing makes a new show public");
  assert.deepEqual(await rows("select * from editor_drafts"), []);
});

test("an order that was left out does not move the show that is published", async () => {
  const edited = await draft(ids.b0, { title: "Edited", sort_order: 0, collection_id: two });
  const wanted = layout([null, "b1", "b2", "b3", "b4", "b5", "b6", "b7", "b0"]);
  assert.deepEqual([...await publishChanges([edited], { [two]: wanted }, [], api)], []);
  assert.equal((await shelf(two))[0], "b0");
});

test("one change that fails leaves the others published and explains itself", async () => {
  const outdated = await draft(ids.a0, { title: "Outdated" }, 7);
  const fine = await draft(ids.a1, { title: "Fine", sort_order: 1, collection_id: one });
  const full = await draft(ids.b1, { title: "No room", sort_order: 0, collection_id: one });
  const failed = await publishChanges([outdated, fine, full], { [one]: [], [two]: [] }, [], api);
  assert.deepEqual([...failed.keys()].sort(), [outdated.key, full.key].sort());
  assert.match(failed.get(full.key), /shelf is full/);
  assert.equal((await rows("select title from anime where slug='a1'"))[0].title, "Fine");
  assert.equal((await rows("select * from editor_drafts")).length, 2, "drafts that failed are kept");
  const offline = { ...api, spots: async () => { throw Error("offline"); } };
  assert.deepEqual([...(await publishChanges([], {}, [one], offline)).entries()], [[orderKey(one), "offline"]]);
});

test("the board shows drafts and a new order in place, and the list says what publishing changes", () => {
  const show = (id, sortOrder, more = {}) => ({ id, collectionId: "s", collectionSlug: "romcom", slug: id, title: id.toUpperCase(), cardImageUrl: "/a.jpg",
    detailImageUrl: "/a.jpg", synopsis: "", editorNote: "", streamingProviders: [], sortOrder, isPublished: true, revision: 2, ...more });
  const collection = (id, slug, sortOrder) => ({ id, slug, title: "The romcom shelf", eyebrow: "", description: "", coverImageUrl: "", sortOrder, isPublished: true, revision: 1 });
  const edit = (id, payload, base = 2, entity = "anime") => ({ key: entity + ":" + id, entity, id, payload, base, revision: 5, state: "saved", error: "", updated: "2026-12-31T00:00:00Z" });
  const collections = [collection("f", "favorites", 0), collection("s", "romcom", 1), { ...collection("t", "drama", 2), title: "The drama shelf" }];
  const drafts = [edit("a", { title: "Better", slug: "better" }), edit("b", { title: "B" }), edit("c", { collection_id: "t", sort_order: 0 }),
    edit("n", { title: "New", slug: "new", collection_id: "s", sort_order: 0, is_published: false }, 0), edit("d", { is_published: false }, 1),
    edit("f", { description: "Hello" }, 1, "collections"), edit("true", { home_title: "Yahallo’s 3×3" }, 1, "site_settings")];
  const settings = { homeTitle: "Yahallo’s 3×3", archiveLabel: "", aboutTitle: "About", aboutBody: "", footerText: "", revision: 1 };
  const shows = editedShows([show("a", 0), show("b", 1), show("c", 2), show("d", 3)], drafts), shelves = editedShelves(collections, drafts);
  // The new show wants the first spot, but a show that lives there keeps it.
  assert.deepEqual(spotIds(shelfLayout(shows, "s")), ["a", "b", "n", "d", null, null, null, null, null]);
  const orders = { s: ["b", "a", "n", "d", null, null, null, null, null] };
  const layouts = Object.fromEntries(collections.map(({ id }) => [id, shelfLayout(shows, id, orders[id])]));
  assert.deepEqual(spotIds(layouts.t), ["c", ...Array(8).fill(null)]);
  const changes = listChanges(shows, shelves, editedSettings(settings, drafts), layouts, orders);
  assert.deepEqual(changes.map(change => [change.key, change.detail, change.problem?.field]), [
    ["anime:a", "Web address, Title", undefined],
    ["anime:c", "Moves to Drama", undefined],
    ["anime:d", "Hidden from visitors", "stale"],
    ["anime:n", "New on Romcom", "artwork"],
    ["order:s", "B and Better trade places", undefined],
    ["collections:f", "Introduction", undefined],
  ], "drafts that match the site are not listed");
  assert.match(changes[0].warning, /old address, “a”/);
});
