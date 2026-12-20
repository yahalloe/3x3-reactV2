const host = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(host && key);

// Keep auth, realtime, and storage SDKs out of anonymous public page loads.
export function needsEditor() {
  if (location.pathname.startsWith("/admin")) return true;
  try {
    return !!localStorage.getItem("sb-" + new URL(host).hostname.split(".")[0] + "-auth-token");
  } catch { return false; }
}

export async function readArchive(signal: AbortSignal) {
  if (needsEditor()) {
    const {supabase} = await import("./supabase");
    if (!supabase) throw Error("Content service unavailable");
    return Promise.all([
      supabase.from("site_settings").select("*").eq("id",true).abortSignal(signal).maybeSingle(),
      supabase.from("collections").select("*").order("sort_order").abortSignal(signal),
      supabase.from("anime").select("*").order("sort_order").abortSignal(signal),
    ] as const);
  }

  async function rows(path: string): Promise<Record<string,unknown>[]> {
    const response = await fetch(new URL("/rest/v1/" + path, host), {
      signal, credentials:"omit", headers:{apikey:key}
    });
    if (!response.ok) throw Error("Could not load the published archive.");
    return response.json();
  }
  const [settings, collections, anime] = await Promise.all([
    rows("site_settings?id=eq.true"),
    rows("collections?order=sort_order.asc"),
    rows("anime?order=sort_order.asc"),
  ]);
  return [
    {data:settings[0],error:null},
    {data:collections,error:null},
    {data:anime,error:null},
  ] as const;
}
