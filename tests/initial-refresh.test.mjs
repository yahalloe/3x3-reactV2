import {test} from "node:test";
import assert from "node:assert/strict";
import {afterFirstLoad} from "../src/lib/initialRefresh.ts";

function schedule(t, {complete = false, idle = true} = {}) {
  const events = new EventTarget();
  const jobs = new Map();
  let calls = 0;
  globalThis.window = Object.assign(events, {
    setTimeout(fn, ms) {
      assert.equal(ms, 2000);
      jobs.set("deadline", fn);
      return "deadline";
    },
    requestIdleCallback: idle ? fn => {
      jobs.set("idle", fn);
      return "idle";
    } : undefined,
    clearTimeout: id => jobs.delete(id),
    cancelIdleCallback: id => jobs.delete(id),
  });
  globalThis.document = {readyState: complete ? "complete" : "loading"};
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  const cancel = afterFirstLoad(() => calls++);
  return {cancel, jobs, load: () => events.dispatchEvent(new Event("load")), calls: () => calls};
}

test("initial public refresh waits for load and idle, then runs once", t => {
  const s = schedule(t);
  assert.ok(!s.jobs.has("idle"));
  s.load();
  assert.equal(s.calls(), 0);
  s.jobs.get("idle")();
  assert.equal(s.calls(), 1);
  assert.equal(s.jobs.size, 0);
});
test("a stalled page still refreshes, with no duplicate on late load", t => {
  const s = schedule(t);
  s.jobs.get("deadline")();
  s.load();
  assert.equal(s.calls(), 1);
  assert.equal(s.jobs.size, 0);
});
test("unmount cancels pending idle and deadline callbacks", t => {
  const s = schedule(t, {complete:true});
  assert.ok(s.jobs.has("idle"));
  s.cancel();
  assert.equal(s.jobs.size, 0);
  assert.equal(s.calls(), 0);
});
test("browsers without idle callbacks refresh at load", t => {
  const s = schedule(t, {idle:false});
  s.load();
  assert.equal(s.calls(), 1);
  assert.equal(s.jobs.size, 0);
});
