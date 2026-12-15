import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { ConfirmDialog } from "./ConfirmDialog";

type Key = { id: string; friendly_name?: string; created_at: string; last_used_at?: string };
const label = (key: Key) => key.friendly_name || "Passkey " + key.id.slice(0, 6);
export const supportsPasskeys = window.isSecureContext && !!window.PublicKeyCredential;

export function passkeyError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (/disabled|not enabled/i.test(message)) return "Passkeys are disabled in Supabase. Use your password for now.";
  if (/cancel|timed out|not allowed|abort/i.test(message)) return "Passkey request canceled or timed out. Try again or use your password.";
  if (/origin|domain|relying party|rp id/i.test(message)) return "Open the editor on the HTTPS domain registered in Supabase.";
  return message || "Passkey request failed. Please try again.";
}

export function PasskeySettings() {
  const [keys,setKeys] = useState<Key[]>([]);
  const [version,refresh] = useState(0);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [error,setError] = useState("");
  const [remove,setRemove] = useState<Key|null>(null);
  const [name,setName] = useState("");
  useEffect(()=>{
    if (!supabase || !supportsPasskeys) return;
    let active=true;
    setBusy(true);
    setError("");
    void supabase.auth.passkey.list().then(({data,error})=>{
      if (error) throw error;
      if (active) setKeys(data ?? []);
    }).catch(e=>{if(active)setError(passkeyError(e));})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[version]);

  async function change(key?: Key) {
    if (!supabase || busy) return;
    setRemove(null);
    setNotice(""); setError(""); setBusy(true);
    try {
      if (key) {
        const result=await supabase.auth.passkey.delete({passkeyId:key.id});
        if(result.error) throw result.error;
        setNotice("Passkey revoked. You can also remove its saved copy from your password manager.");
      } else {
        const {data,error}=await supabase.auth.registerPasskey();
        if(error) throw error;
        let message="Passkey added. Test it in a private browser window before signing out.";
        if(name.trim() && data){
          const result=await supabase.auth.passkey.update({passkeyId:data.id,friendlyName:name.trim()});
          if(result.error) message="Passkey added, but its name could not be saved.";
        }
        setName(""); setNotice(message);
      }
      refresh(v=>v+1);
    } catch(e){setError(passkeyError(e));}
    finally{setBusy(false);}
  }

  return <section className="admin-panel max-w-3xl mb-5 grid gap-4">
    <h2 className="text-xl font-bold">Passkeys</h2>
    <p className="text-sm text-zinc-300">Use Face ID or your device screen lock. Keep your password or a second passkey available for recovery.</p>
    {supportsPasskeys ? <>
      <label className="editor-label">Passkey name (optional)
        <input className="admin-input mt-2" placeholder="My iPhone" maxLength={120} value={name} onChange={e=>setName(e.target.value)}/>
      </label>
      <button type="button" className="admin-button" disabled={busy} onClick={()=>void change()}>Add passkey</button>
      {keys.map(key=><div className="flex items-center gap-3 border-t border-white/10 pt-3" key={key.id}>
        <div className="flex-1 break-words"><strong>{label(key)}</strong>
          <p className="text-xs text-zinc-400">Added {new Date(key.created_at).toLocaleDateString()} · {key.last_used_at ? "Last used "+new Date(key.last_used_at).toLocaleDateString() : "Never used"}</p>
        </div>
        <button type="button" disabled={busy} className="editor-secondary-button" onClick={()=>setRemove(key)}>Revoke</button>
      </div>)}
      {error && <p role="alert">{error} <button className="editor-text-button" disabled={busy} onClick={()=>refresh(v=>v+1)}>Refresh</button></p>}
      <p role="status" className="text-sm">{busy?"Checking passkeys…":notice}</p>
    </> : <p>Use a supported browser on the HTTPS site to manage passkeys.</p>}
    {remove && <ConfirmDialog title="Revoke this passkey?" confirm="Revoke" onCancel={()=>setRemove(null)} onConfirm={()=>void change(remove)}>
      {label(remove)} will stop working on all synced devices. {keys.length===1 && "This is your last passkey. Make sure you know your password first."}
    </ConfirmDialog>}
  </section>;
}
