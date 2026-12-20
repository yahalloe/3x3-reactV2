import { test } from "node:test";
import assert from "node:assert/strict";
import rebuild from "../api/rebuild.js";

test("only a verified editor on production may enqueue a rebuild", async (t) => {
  const hook = "https://example.invalid/private";
  const env = {
    VERCEL_ENV: "production",
    VITE_SUPABASE_URL: "https://db.invalid",
    VITE_SUPABASE_PUBLISHABLE_KEY: "public",
    ARCHIVE_DEPLOY_HOOK: hook,
  };
  const previous = { ...process.env };
  Object.assign(process.env, env);
  t.after(() => {
    for (const name of Object.keys(env)) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  });
  let authorized = false,
    jobs = 0,
    fail = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.method, "POST");
    if (String(url) === hook) {
      assert.equal(options.headers, undefined);
      jobs++;
      if (fail) throw Error(hook);
      return Response.json({ job: { id: "jobid" } });
    }
    assert.equal(String(url), "https://db.invalid/rest/v1/rpc/is_content_admin");
    assert.equal(options.headers.authorization, "Bearer editor");
    return Response.json(authorized);
  });
  async function status(method = "POST", authorization = "Bearer editor") {
    const response = {
      setHeader() {},
      status(code) {
        this.code = code;
        return this;
      },
      end() {},
      json(body) {
        assert.deepEqual(body, { queued: true });
      },
    };
    await rebuild({ method, headers: { authorization } }, response);
    return response.code;
  }
  assert.equal(await status("GET"), 405);
  assert.equal(await status("POST", ""), 401);
  assert.equal(await status(), 403);
  authorized = true;
  process.env.VERCEL_ENV = "preview";
  assert.equal(await status(), 503);
  process.env.VERCEL_ENV = "production";
  delete process.env.ARCHIVE_DEPLOY_HOOK;
  assert.equal(await status(), 503);
  assert.equal(jobs, 0);
  process.env.ARCHIVE_DEPLOY_HOOK = hook;
  assert.equal(await status(), 202);
  assert.equal(jobs, 1);
  fail = true;
  assert.equal(await status(), 502);
  fail = false;
  assert.equal(await status(), 202, "retrying the rebuild does not require a new publication");
});

test("a slow Vercel confirmation queues once and a real timeout stays unconfirmed", async (t) => {
  const hook = "https://example.invalid/slow";
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = {
    ...process.env, VERCEL_ENV: "production", VITE_SUPABASE_URL: "https://db.invalid",
    VITE_SUPABASE_PUBLISHABLE_KEY: "public", ARCHIVE_DEPLOY_HOOK: hook,
  };
  let latency = 7_200;
  let posts = 0;
  const deadlines = new Map();
  t.mock.method(AbortSignal, "timeout", ms => {
    const controller = new AbortController();
    deadlines.set(controller.signal, { ms, controller });
    return controller.signal;
  });
  t.mock.method(globalThis, "fetch", async (url, { signal }) => {
    if (String(url) !== hook) return Response.json(true);
    posts++;
    const { ms, controller } = deadlines.get(signal);
    if (latency >= ms) controller.abort(new DOMException("Timed out", "TimeoutError"));
    signal.throwIfAborted();
    return Response.json({ job: { id: "slow", state: "PENDING" } });
  });
  const request = {method:"POST", headers:{authorization:"Bearer editor"}};
  const response = {
    setHeader() {}, status(code) { this.code = code; return this; },
    end() {}, json(body) { this.body = body; }
  };
  await rebuild(request, response);
  assert.equal(response.code, 202);
  assert.deepEqual(response.body, { queued:true });
  assert.equal(posts, 1);
  latency = 60_000;
  await rebuild(request, response);
  assert.equal(response.code, 504);
  assert.equal(posts, 2, "no automatic retry on uncertain delivery");
});
