import { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";

const messages = {
  idle: "",
  waiting: "Saved. Updating your site…",
  queued: "Saved. Visitors see the change now, and link previews catch up in a few minutes.",
  local: "Saved locally. This preview never deploys.",
  setup: "Saved. Visitors see the change now, but link previews only update from the live site’s editor.",
  delayed: "Saved. The site update is taking a while. Check Deployments in Vercel before retrying.",
  failed: "Saved, but the site update couldn’t be confirmed. Link previews may be out of date.",
};

export function usePublicationStatus() {
  const [status, setStatus] = useState<keyof typeof messages>("idle");
  const latest = useRef(0);
  // Good news clears itself. Problems stay until they are dismissed.
  useEffect(() => {
    if (status !== "queued" && status !== "local") return;
    const timer = setTimeout(() => setStatus("idle"), 8000);
    return () => clearTimeout(timer);
  }, [status]);
  async function rebuild() {
    // A newer publication can start before the previous hook responds.
    const request = ++latest.current;
    const report = (next: keyof typeof messages) => {
      if (latest.current === request) setStatus(next);
    };
    if (import.meta.env.DEV && import.meta.env.MODE === "studio") {
      report("local");
      return;
    }
    report("waiting");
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
      else if (result.status === 202 && (await result.json()).queued) report("queued");
      else report("failed");
    } catch (error) {
      report(error instanceof Error && error.name === "TimeoutError" ? "delayed" : "failed");
    }
  }
  const banner = status !== "idle" && (
    <div className="build-status" role="status">
      {messages[status]}
      {(status === "failed" || status === "setup" || status === "delayed") && (
        <button type="button" className="editor-text-button" onClick={rebuild}>
          Retry update
        </button>
      )}
      {status !== "waiting" && (
        <button type="button" aria-label="Dismiss update status" onClick={() => setStatus("idle")}>
          ×
        </button>
      )}
    </div>
  );
  return { banner, rebuild };
}
