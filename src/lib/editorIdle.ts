import { supabase } from "./supabase";

const idleLimit = 30 * 60_000;
const key = "archive:last-active";

// Browser-side timeout shared by tabs. Supabase controls server token lifetimes.
export function watchEditorSession() {
  const client = supabase;
  if (!client) return;
  let signedIn = false;
  let last = 0;
  let written = 0;
  let expiring = false;
  function touch() {
    last = Date.now();
    if (last - written < 5000) return;
    try { localStorage.setItem(key, String(last)); } catch { /* memory only */ }
    written = last;
  }
  function check() {
    if (!signedIn || expiring) return;
    try { last = Math.max(last, Number(localStorage.getItem(key)) || 0); } catch { /* memory only */ }
    if (Date.now() - last < idleLimit) return;
    expiring = true;
    window.dispatchEvent(new Event("archive:idle"));
    void client!.auth.signOut({scope:"local"}).then(({error})=>{
      if (error) console.warn("Session sign-out failed. Will retry.");
    }).finally(()=>{expiring=false;});
  }
  function interact(event: Event) {
    if (!signedIn || !event.isTrusted) return;
    check();
    if (!expiring) touch();
  }
  const {data:{subscription}} = client.auth.onAuthStateChange((event,session)=>{
    if (!session) { signedIn=false;last=written=0;return; }
    if (signedIn) return;
    signedIn = true;
    if (event === "INITIAL_SESSION") {
      try { last = Number(localStorage.getItem(key)) || 0; } catch { /* memory only */ }
    }
    if (!last) touch();
    window.setTimeout(check,0);
  });
  const events=["pointerdown","keydown","wheel","touchstart"];
  events.forEach(type=>window.addEventListener(type,interact,{passive:true,capture:true}));
  document.addEventListener("visibilitychange",check);
  const timer=window.setInterval(check,15000);
  return ()=>{
    subscription.unsubscribe();
    clearInterval(timer);
    document.removeEventListener("visibilitychange",check);
    events.forEach(type=>window.removeEventListener(type,interact,true));
  };
}
