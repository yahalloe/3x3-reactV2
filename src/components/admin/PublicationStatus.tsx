import { useCallback, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";

// Visitors already see the change by now. These are about the copies made while the site builds.
const problems = {
  setup: "Published. Link previews only update from the live site’s editor.",
  delayed: "Published. Updating the link previews is taking a while. Check Deployments in Vercel before retrying.",
  failed: "Published, but the link previews may be out of date.",
};

/** Asks Vercel to rebuild the site after publishing. It only speaks up when that goes wrong. */
export function useRebuild() {
  const [problem, setProblem] = useState<keyof typeof problems | null>(null);
  const latest = useRef(0);
  const rebuild = useCallback(async () => {
    // A newer publication can start before the previous hook responds.
    const request = ++latest.current;
    const report = (next: keyof typeof problems | null) => {
      if (latest.current === request) setProblem(next);
    };
    report(null);
    if (import.meta.env.DEV && import.meta.env.MODE === "studio") return;
    try {
      const token = (await supabase?.auth.getSession())?.data.session?.access_token;
      if (!token) throw Error();
      const result = await fetch("/api/rebuild", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        // Allow for both upstream calls (8s + 40s) and network latency.
        signal: AbortSignal.timeout(55_000),
        redirect: "error",
        keepalive: true,
      });
      if (result.status === 503) report("setup");
      else if (result.status === 504) report("delayed");
      else if (result.status !== 202 || !(await result.json()).queued) report("failed");
    } catch (error) {
      report(error instanceof Error && error.name === "TimeoutError" ? "delayed" : "failed");
    }
  }, []);
  return { rebuild, message: problem && problems[problem], dismiss: useCallback(() => setProblem(null), []) };
}
