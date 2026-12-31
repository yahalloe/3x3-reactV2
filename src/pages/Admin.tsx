import { useEffect, useState, type FormEvent } from "react";
import { Mark } from "../components/ArchiveIcon";
import { SiteNavigation } from "../components/SiteNavigation";
import { Field } from "../components/admin/EditorControls";
import { passkeyError, supportsPasskeys } from "../components/admin/PasskeySettings";
import { Workspace } from "../components/admin/Workspace";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import "../styles/studio.css";

export function Admin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [account, setAccount] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (account === null) document.title = "Studio · Yahallo"; }, [account]);

  useEffect(() => {
    if (!supabase) { setChecking(false); return; }
    const client = supabase;
    let active = true;
    const lock = () => {
      active=false;
      setChecking(false);
      setAccount(null);
      setError("Session expired after 30 minutes of inactivity. Sign in again.");
    };
    window.addEventListener("archive:idle",lock);
    void (async () => {
      try {
        const { data: { user }, error: userError } = await client.auth.getUser();
        if (userError || !user) return;
        const grant = await client.from("content_admins").select("user_id").eq("user_id", user.id).maybeSingle();
        if (grant.error) throw grant.error;
        if (active && grant.data) setAccount(user.email ?? "");
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Could not check editor access."); }
      finally { if (active) setChecking(false); }
    })();
    const { data: { subscription } } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setAccount(null);
    });
    return () => { active = false; window.removeEventListener("archive:idle",lock); subscription.unsubscribe(); };
  }, []);

  const signIn = async (event?: FormEvent) => {
    event?.preventDefault(); if (!supabase || signingIn) return;
    setSigningIn(true); setError("");
    try {
      const result = !event ? await supabase.auth.signInWithPasskey() : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (!result.data.user) throw new Error("Unable to sign in.");
      const grant = await supabase.from("content_admins").select("user_id").eq("user_id", result.data.user.id).maybeSingle();
      if (grant.error) throw grant.error;
      if (!grant.data) { await supabase.auth.signOut({scope:"local"}); throw new Error("This account does not have editor access."); }
      setAccount(result.data.user.email ?? email); setPassword("");
    } catch (cause) { setError(!event ? passkeyError(cause) : cause instanceof Error ? cause.message : "Sign-in failed. Please try again."); }
    finally { setSigningIn(false); }
  };

  if (account !== null) return <div className="studio"><Workspace email={account} /></div>;
  return <div className="studio"><div className="archive"><SiteNavigation studio /></div><main className="studio-login card">
    <h1>Archive <Mark>studio</Mark></h1><p className="page-lead">Sign in to edit your shows and collections.</p>
    {!isSupabaseConfigured ? <p>Configure Supabase in .env.local and restart the dev server.</p> : checking ? <p role="status">Checking editor access…</p> : <form onSubmit={signIn} className="stack">
      {supportsPasskeys && <>
        <button type="button" disabled={signingIn} className="admin-button" onClick={()=>void signIn()}>Sign in with passkey</button>
        <p className="field-hint">Or use your password</p>
      </>}
      <Field label="Email" type="email" autoComplete="username" value={email} onChange={setEmail} /><Field label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
      <button disabled={signingIn} className="editor-secondary-button">{signingIn ? "Signing in…" : "Sign in"}</button>
    </form>}{error && <p role="alert" className="panel-note">{error}</p>}
  </main></div>;
}
