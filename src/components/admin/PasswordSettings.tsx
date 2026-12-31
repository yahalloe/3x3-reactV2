import { useState, type FormEvent } from "react";
import { supabase } from "../../lib/supabase";
import { passwordValidation } from "../../lib/adminModel";
import { Field } from "./EditorControls";

export function PasswordSettings({ email, runAction, busy }: { email: string; busy: boolean; runAction: (saving: string, success: string, action: () => Promise<void>) => Promise<void> }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const changePassword = (event: FormEvent) => {
    event.preventDefault();
    const validation = passwordValidation(current, next, confirmation);
    setError(validation);
    if (validation) return;
    void runAction("Updating your password…", "Your password has been changed.", async () => {
      if (!supabase || !email) throw new Error("Sign in again before changing your password.");
      const verified = await supabase.auth.signInWithPassword({ email, password: current });
      if (verified.error) throw new Error("Your current password could not be verified. Please try again.");
      const result = await supabase.auth.updateUser({ password: next });
      if (result.error) throw result.error;
      setCurrent(""); setNext(""); setConfirmation("");
    });
  };
  return <section className="card"><h2>Password</h2><p className="field-hint">You are signed in as {email}.</p>
    <form onSubmit={changePassword}><fieldset disabled={busy} className="stack">
      <Field label="Current password" type="password" autoComplete="current-password" value={current} onChange={setCurrent} />
      <Field label="New password" type="password" autoComplete="new-password" value={next} onChange={setNext} />
      <p className="field-hint">At least 8 characters. Your account’s password rules also apply.</p>
      <Field label="Confirm new password" type="password" autoComplete="new-password" value={confirmation} onChange={setConfirmation} />
      {error && <p role="alert" className="panel-note">{error}</p>}
      <button className="admin-button" disabled={busy}>{busy ? "Updating…" : "Change password"}</button>
    </fieldset></form>
  </section>;
}
