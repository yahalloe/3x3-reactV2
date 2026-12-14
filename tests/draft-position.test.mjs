import test from "node:test";
import assert from "node:assert/strict";
import { draftPosition } from "../src/lib/adminModel.ts";

test("a stale Drama draft can reuse the hidden show's own position", () => {
  const entries = Array.from({length:9}, (_, sortOrder) => ({id:String(sortOrder), sortOrder}));
  assert.equal(draftPosition(entries, -1, "5"), 5);
  assert.equal(draftPosition(entries, 2, "5"), 5);
  assert.equal(draftPosition(entries, 2, "new"), -1);
  assert.equal(draftPosition([], 7, "new"), 7);
});
