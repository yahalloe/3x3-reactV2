// Vercel Node function. The deploy hook is a secret, never a VITE_* variable.
export default async function rebuild(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  const authorization = req.headers.authorization;
  if (!/^Bearer [^\s]+$/i.test(authorization ?? "")) return res.status(401).end();
  const {
    VITE_SUPABASE_URL: host,
    VITE_SUPABASE_PUBLISHABLE_KEY: key,
    ARCHIVE_DEPLOY_HOOK: hook,
    VERCEL_ENV: environment,
  } = process.env;
  if (environment !== "production" || !host || !key || !hook) return res.status(503).end();
  try {
    // Supabase verifies the visitor's JWT and evaluates the existing admin grant.
    const check = await fetch(new URL("/rest/v1/rpc/is_content_admin", host), {
      method: "POST",
      headers: { authorization, apikey: key, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(8_000),
      redirect: "error",
    });
    if (!check.ok || (await check.json()) !== true) return res.status(403).end();
  } catch {
    return res.status(502).end();
  }
  // Hook acceptance can take longer than six seconds. Never auto-retry a
  // timed-out POST, as Vercel may already have scheduled the deployment.
  const signal = AbortSignal.timeout(40_000);
  try {
    const job = await fetch(hook, {
      method: "POST",
      signal,
      redirect: "error",
    });
    if (!job.ok || !(await job.json()).job?.id) return res.status(502).end();
    return res.status(202).json({ queued: true });
  } catch (error) {
    // Fetch errors may contain the secret URL.
    if (signal.aborted || error?.name === "TimeoutError") return res.status(504).end();
    return res.status(502).end();
  }
}
