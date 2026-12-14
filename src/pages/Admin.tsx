import {Detail} from "../components/AnimePage";
import "../styles/studio.css";
import {preferredCover} from "../lib/covers";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { type Anime, type Collection, useContent } from "../content/ContentProvider";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { animeImportFields } from "../lib/jikan";
import { collectionPositions, firstFreePosition, positionIsAvailable } from "../lib/adminModel";
import { JikanAnimePicker } from "../components/JikanAnimePicker";
import { AnimeLibrary, Cover, Field, PositionPicker, SaveToast, SectionTitle, TextArea, type SaveNotice } from "../components/admin/EditorControls";
import { DraftBar } from "../components/admin/DraftBar";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { RecoveryPanel } from "../components/admin/RecoveryPanel";
import { animePayload, restoreAnime, collectionPayload, restoreCollection, settingsPayload, restoreSettings, type AnimeForm } from "../lib/editorPayloads";
import { SignOutDialog } from "../components/admin/SignOutDialog";
import { PasswordSettings } from "../components/admin/PasswordSettings";
import { ArtworkPicker } from "../components/admin/ArtworkPicker";


type Tab = "anime" | "collections" | "recovery" | "site" | "account";
const tabPaths: Record<Tab,string> = {
 anime:"M4 3h16v18H4z M9 8l7 4-7 4z",
 collections:"M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z",
 recovery:"M4 10a8 8 0 1 1 1 7 M4 4v6h6 M12 8v5l3 2",
 site:"M4 4h16v16H4z M4 9h16 M8 13h8 M8 16h5",
 account:"M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0"
};
const tabs: { id: Tab; label: string }[] = [
  { id: "anime", label: "Anime" }, { id: "collections", label: "Collections" },
  { id: "recovery", label: "Recovery" }, { id: "site", label: "Site" }, { id: "account", label: "Account" },
];
const blankAnime = (collectionId = "", sortOrder = -1): AnimeForm => ({ id: crypto.randomUUID(), collectionId, slug: "", title: "", cardImageUrl: "", detailImageUrl: "", synopsis: "", streamingProviders: [], sortOrder, isPublished: false, editorNote: "", revision: 0 });
const formFromAnime = (entry: Anime): AnimeForm => ({ editorNote: typeof entry.editorNote === "string" ? entry.editorNote : "", revision: entry.revision, id: entry.id, collectionId: entry.collectionId, slug: entry.slug, title: entry.title, cardImageUrl: preferredCover(entry.slug,entry.cardImageUrl,entry.artworkLocked)??entry.cardImageUrl, detailImageUrl: preferredCover(entry.slug,entry.detailImageUrl,entry.artworkLocked)??entry.detailImageUrl, synopsis: entry.synopsis, streamingProviders: entry.streamingProviders, sortOrder: entry.sortOrder, isPublished: entry.isPublished, artworkLocked: entry.artworkLocked ?? false, focalX: entry.focalX ?? 50, focalY: entry.focalY ?? 50 });

export function Admin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [account, setAccount] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) { setChecking(false); return; }
    const client = supabase;
    let active = true;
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
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const signIn = async (event: FormEvent) => {
    event.preventDefault(); if (!supabase || signingIn) return;
    setSigningIn(true); setError("");
    try {
      const result = await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (!result.data.user) throw new Error("Unable to sign in.");
      const grant = await supabase.from("content_admins").select("user_id").eq("user_id", result.data.user.id).maybeSingle();
      if (grant.error) throw grant.error;
      if (!grant.data) throw new Error("This account does not have editor access.");
      setAccount(result.data.user.email ?? email); setPassword("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Sign-in failed. Please try again."); }
    finally { setSigningIn(false); }
  };

  if (account !== null) return <AdminWorkspace email={account} />;
  return <AdminShell><Link to="/" className="editor-text-button">← View archive</Link><section className="admin-panel studio-login mx-auto max-w-md">
    <p className="studio-brand">yahalloe</p><h1>Archive editor</h1><p className="studio-caption">Sign in to manage your shows and collections.</p>
    {!isSupabaseConfigured ? <p className="text-sm text-zinc-400">Configure Supabase in .env.local and restart the dev server.</p> : checking ? <p role="status">Checking editor access…</p> : <form onSubmit={signIn} className="grid gap-5">
      <Field label="Email" type="email" autoComplete="username" value={email} onChange={setEmail} /><Field label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
      <button disabled={signingIn} className="admin-button">{signingIn ? "Signing in…" : "Sign in"}</button>
    </form>}{error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
  </section></AdminShell>;
}

function AdminWorkspace({ email }: { email: string }) {
  const { anime: allAnime, collections: allCollections, settings, refresh, error: contentError } = useContent();
  const anime=allAnime.filter(a=>!a.deletedAt), collections=allCollections.filter(c=>!c.deletedAt);
  const [publishing,setPublishing]=useState(false);
  const [draftSession,setDraftSession]=useState(0);
  const [confirmation,setConfirmation]=useState<{title:string;action:()=>void}|null>(null);
  const editableCollections = collectionPositions(collections);
  const [preview,setPreview]=useState(false);
  const [tab, setTab] = useState<Tab>("anime");
  const [step, setStep] = useState<"details" | "placement">("details");
  const [form, setForm] = useState<AnimeForm>(() => blankAnime(collections[0]?.id, firstFreePosition(anime.filter((item) => item.collectionId === collections[0]?.id))));
  const [baseline, setBaseline] = useState(form);
  const [collectionForm, setCollectionForm] = useState<Collection | null>(null);
  const [collectionBaseline, setCollectionBaseline] = useState<Collection | null>(null);
  const [settingsForm, setSettingsForm] = useState(settings);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const working = useRef(false);
  const [notice, setNotice] = useState<SaveNotice | null>(null);
  const dismissNotice = useCallback(() => setNotice(null), []);
  const published = async (visible=true) => {
    await refresh();
    setNotice({kind:"success",message:visible?"Published to the archive.":"Saved as hidden. Enable visibility to show it in the archive."});
    try { localStorage.setItem("archive:published:changed",String(Date.now())); } catch { /* Optional cross-tab signal */ }
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  const existing = anime.some((entry) => entry.id === form.id);
  const collectionEntries = anime.filter((entry) => entry.collectionId === form.collectionId);
  const canPlace = positionIsAvailable(collectionEntries, form.sortOrder, form.id);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (!settingsDirty) setSettingsForm(settings); }, [settings, settingsDirty]);
  useEffect(() => {
    if (!dirty && !collections.some((entry) => entry.id === form.collectionId) && collections[0]) {
      const updated = { ...form, collectionId: collections[0].id, sortOrder: firstFreePosition(anime.filter((entry) => entry.collectionId === collections[0].id)) };
      setForm(updated); setBaseline(updated);
    }
  }, [anime, collections, dirty, form]);
  useEffect(() => {
    const shelves = collectionPositions(collections);
    const refreshed=shelves.find(item=>item.id===collectionForm?.id);
    if(refreshed && collectionForm===collectionBaseline && (refreshed.revision??0)>(collectionForm?.revision??0)){
      setCollectionForm(refreshed);
      setCollectionBaseline(refreshed);
      return;
    }
    const isMainPage = collectionForm?.id === collections.find((collection) => collection.slug === "favorites")?.id;
    if (isMainPage || (shelves[0] && (!collectionForm || (!/^[0-9a-f]{8}-/i.test(collectionForm.id) && !shelves.some((entry) => entry.id === collectionForm.id))))) { setCollectionForm(shelves[0] ?? null); setCollectionBaseline(shelves[0] ?? null); }
  }, [collections, collectionForm, collectionBaseline]);

  const runAction = async (saving: string, success: string, action: () => Promise<void>) => {
    if (working.current) return;
    working.current = true; setBusy(true); setNotice({ kind: "saving", message: saving });
    try { await action(); setNotice({ kind: "success", message: success }); }
    catch (cause) { setNotice({ kind: "error", message: cause instanceof Error ? cause.message : typeof cause === "object" && cause && "message" in cause ? String(cause.message) : "Something went wrong. Please try again." }); }
    finally { working.current = false; setBusy(false); }
  };
  const replaceDraft = (next: AnimeForm) => {
    const apply=()=>{setForm(next);setBaseline(next);setStep("details");};
    if(dirty){setConfirmation({title:"Switch anime? Your saved draft will remain available.",action:apply});return;}
    apply();
  };
  const newAnime = () => replaceDraft(blankAnime(form.collectionId, firstFreePosition(collectionEntries)));
  const deleteAnime = () => {
    if(!existing)return;
    setConfirmation({title:`Move ${form.title} to Trash?`, action:()=>{
    void runAction("Moving to Trash…", "Anime moved to Trash. You can restore it.", async () => {
      if (!supabase) throw new Error("The content service is not configured.");
      const result = await supabase.from("anime").update({deleted_at:new Date().toISOString(),is_published:false}).eq("id", form.id).eq("revision",form.revision??1).select("id").single();
      if (result.error) throw result.error;
      const next = blankAnime(form.collectionId, form.sortOrder); setForm(next); setBaseline(next); await refresh();
    }); }});
  };
  const chooseCollection = (next: Collection) => {
    const apply=()=>{setCollectionForm(next);setCollectionBaseline(next);};
    if(JSON.stringify(collectionForm)!==JSON.stringify(collectionBaseline)){setConfirmation({title:"Switch collection? Your saved draft will remain available.",action:apply});return;}apply();
  };
  return <AdminShell>
    {publishing&&<p role="status" className="mb-4 text-cyan-200">Publishing… Please keep this page open.</p>}
    <div inert={publishing}>
    <header className="studio-header"><div><Link to="/" className="studio-brand">yahalloe</Link><h1>Archive editor</h1></div><button type="button" className="editor-secondary-button" disabled={busy||publishing} onClick={() => setSignOutOpen(true)}>Sign out</button></header>
    <nav aria-label="Editor sections" className="studio-tabs">
      {tabs.map((item) => <button key={item.id} type="button" aria-current={tab === item.id ? "page" : undefined} aria-controls={`editor-${item.id}`} disabled={busy} onClick={() => {setTab(item.id);window.scrollTo({top:0,behavior:"instant"});}} className={`flex min-w-fit items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${tab === item.id ? "bg-cyan-300 text-zinc-950" : "text-zinc-400 hover:bg-white/5 hover:text-white"}`}><svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true"><path d={tabPaths[item.id]}/></svg><span>{item.label}</span></button>)}
    </nav>
    {contentError && <p role="alert" className="mb-4 rounded-xl bg-amber-400/10 p-3 text-sm text-amber-200">Content could not be refreshed: {contentError}</p>}
    <fieldset disabled={busy||publishing} className="min-w-0">
      <div id="editor-anime" hidden={tab !== "anime"}>
        <div className="editor-columns"><AnimeLibrary anime={anime} selectedId={form.id} onSelect={(entry) => replaceDraft(formFromAnime(entry))} onNew={newAnime} />
          <form onSubmit={event=>event.preventDefault()} className="admin-panel min-w-0 p-0!">
            <div className="flex items-center gap-3 border-b border-white/10 p-5"><Cover src={form.cardImageUrl} title="" className="h-14 w-11 rounded-lg" /><div className="min-w-0 flex-1"><p className="section-label">{existing ? "Edit anime" : "Add to your archive"}</p><h2 className="mt-1 truncate">{form.title || "Find your next favorite"}</h2></div>{dirty && <span className="text-xs text-amber-300">Unsaved</span>}</div>
            <div className="studio-steps">{(["details", "placement"] as const).map((item, index) => <button type="button" key={item} aria-pressed={step === item} onClick={() => setStep(item)} className={`rounded-full px-4 py-2 text-xs font-semibold ${step === item ? "bg-white/10 text-cyan-200" : "text-zinc-500 hover:text-white"}`}>{index + 1}. {item === "details" ? "Details" : "Placement"}</button>)}</div>
            <div className="grid gap-5 p-5">
              {step === "details" ? <>
                <JikanAnimePicker key={form.id} onSelect={(entry) => setForm((current) => ({ ...current, ...animeImportFields(entry), artworkLocked: false, focalX: 50, focalY: 50 }))} />
                <button type="button" aria-expanded={preview} className="editor-secondary-button" onClick={()=>setPreview(!preview)}>{preview?"Close preview":"Preview details"}</button>
                {preview && <div className="entry draft-preview" inert>
                  <Detail anime={{...form,collectionSlug:collections.find(c=>c.id===form.collectionId)?.slug??""}} offset={0} parent="/" title={collections.find(c=>c.id===form.collectionId)?.title} position={form.sortOrder+1} count={9}/>
                </div>}
                <ArtworkPicker key={`${form.id}:${form.slug}`} slug={form.slug} title={form.title} value={form} onChange={(patch) => setForm((current) => ({ ...current, ...patch }))} />
                <Field label="Title" value={form.title} onChange={(title) => setForm({ ...form, title })} required={false} />
                <TextArea label="Your take" rows={4} value={form.editorNote} onChange={(editorNote)=>setForm({...form,editorNote})} />
                <details className="rounded-xl border border-white/10 p-4"><summary className="text-sm font-semibold">Synopsis & image details</summary><div className="mt-4 grid gap-4"><TextArea label="Synopsis" rows={5} value={form.synopsis} onChange={(synopsis) => setForm({ ...form, synopsis })} /><Field label="Card image URL" value={form.cardImageUrl} onChange={(cardImageUrl) => setForm({ ...form, cardImageUrl, artworkLocked:true, detailImageUrl:form.detailImageUrl===form.cardImageUrl?cardImageUrl:form.detailImageUrl })} required={false} /><Field label="Detail image URL" value={form.detailImageUrl} onChange={(detailImageUrl) => setForm({ ...form, detailImageUrl, artworkLocked:true })} required={false} /><Field label="URL slug" value={form.slug} onChange={(slug) => setForm({ ...form, slug })} required={false} /></div></details>
                <button type="button" className="editor-secondary-button justify-self-end" onClick={() => setStep("placement")}>Choose position →</button>
              </> : <>
                <label className="editor-label">Collection<select className="admin-input mt-1.5" value={form.collectionId} onChange={(event) => { const collectionId = event.target.value; setForm({ ...form, collectionId, sortOrder: firstFreePosition(anime.filter((entry) => entry.collectionId === collectionId), form.id) }); }}><option value="" disabled>Select a collection</option>{collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.title}</option>)}</select></label>
                <PositionPicker items={collectionEntries.map((entry) => ({ ...entry, image: entry.cardImageUrl }))} currentId={form.id} value={form.sortOrder} onChange={(sortOrder) => setForm({ ...form, sortOrder })} />
                <div className="flex flex-wrap gap-5 border-t border-white/10 pt-4">{(["netflix", "crunchyroll"] as const).map((provider) => <label key={provider} className="flex items-center gap-2 text-sm capitalize"><input type="checkbox" checked={form.streamingProviders.includes(provider)} onChange={() => setForm({ ...form, streamingProviders: form.streamingProviders.includes(provider) ? form.streamingProviders.filter((item) => item !== provider) : [...form.streamingProviders, provider] })} />{provider}</label>)}</div>

              </>}
            </div>
            <label className="flex items-center gap-2 text-sm px-5"><input type="checkbox" checked={form.isPublished} onChange={(event) => setForm({ ...form, isPublished: event.target.checked })} />Visible in the public archive</label>
            <div className="studio-trash"><div>{existing && <button type="button" className="px-2 py-2 text-sm text-red-300 hover:text-red-200" onClick={deleteAnime}>Move to Trash</button>}</div></div><div className="studio-save"><DraftBar onPublishing={setPublishing} key={draftSession+":"+form.id+":"+form.revision} entity="anime" id={form.id} account={email} payload={animePayload(form)} baseRevision={form.revision??0} dirty={dirty} onRestore={p=>setForm(restoreAnime(form,p))} validate={()=>!form.title.trim()||!form.cardImageUrl||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)?"Add a title, image and valid slug.":!canPlace?"Choose an available position.":null} onPublished={async(revision)=>{const next={...form,revision};setForm(next);setBaseline(next);await published(form.isPublished && !!collections.find(c=>c.id===form.collectionId)?.isPublished);}} /></div>
          </form>
        </div>
      </div>
      <div id="editor-collections" hidden={tab !== "collections"}>
        <section className="admin-panel"><div className="mb-5 flex items-start justify-between gap-4"><SectionTitle title="Collections">Choose a shelf to edit, or create a new one.</SectionTitle><button type="button" className="editor-secondary-button" onClick={() => chooseCollection({ id: crypto.randomUUID(), slug: "", title: "", eyebrow: "Genre collection", description: "", coverImageUrl: "", sortOrder: firstFreePosition(editableCollections), isPublished: false, revision: 0 })}>+ New collection</button></div>
          <div className="mb-6 flex gap-3 overflow-x-auto pb-2">{editableCollections.map((entry) => <button type="button" key={entry.id} aria-pressed={collectionForm?.id === entry.id} onClick={() => chooseCollection(entry)} className={`flex min-w-48 items-center gap-3 rounded-xl border p-3 text-left ${collectionForm?.id === entry.id ? "border-cyan-300/50 bg-cyan-300/10" : "border-white/10 hover:bg-white/5"}`}><Cover src={entry.coverImageUrl} title="" className="h-12 w-12 rounded-lg" /><span className="text-sm font-semibold">{entry.title}</span></button>)}</div>
          {collectionForm && <form onSubmit={event=>event.preventDefault()} className="grid gap-6 lg:grid-cols-[1fr_320px]"><div className="grid gap-4"><Field label="Title" value={collectionForm.title} onChange={(title) => setCollectionForm({ ...collectionForm, title })} /><Field label="URL slug" value={collectionForm.slug} onChange={(slug) => setCollectionForm({ ...collectionForm, slug })} /><Field label="Eyebrow" value={collectionForm.eyebrow} onChange={(eyebrow) => setCollectionForm({ ...collectionForm, eyebrow })} /><TextArea label="Description" rows={3} value={collectionForm.description} onChange={(description) => setCollectionForm({ ...collectionForm, description })} /><Field label="Cover image URL" value={collectionForm.coverImageUrl} onChange={(coverImageUrl) => setCollectionForm({ ...collectionForm, coverImageUrl })} /></div><div className="grid content-start gap-5"><PositionPicker items={editableCollections.map((entry) => ({ ...entry, image: entry.coverImageUrl }))} currentId={collectionForm.id} value={collectionForm.sortOrder} onChange={(sortOrder) => setCollectionForm({ ...collectionForm, sortOrder })} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={collectionForm.isPublished} onChange={(event) => setCollectionForm({ ...collectionForm, isPublished: event.target.checked })} />Published</label><DraftBar onPublishing={setPublishing} key={draftSession+":"+collectionForm.id+":"+collectionForm.revision} entity="collections" id={collectionForm.id} account={email} payload={collectionPayload(collectionForm)} baseRevision={collectionForm.revision??0} dirty={JSON.stringify(collectionForm)!==JSON.stringify(collectionBaseline)} onRestore={p=>setCollectionForm(restoreCollection(collectionForm,p))} validate={()=>collectionForm.slug==="favorites"?"The homepage slug is reserved.":!positionIsAvailable(editableCollections,collectionForm.sortOrder,collectionForm.id)?"Choose an available position.":null} onPublished={async(revision)=>{const next={...collectionForm,revision};setCollectionForm(next);setCollectionBaseline(next);await published(collectionForm.isPublished);}} /></div></form>}
        </section>
      </div>
      <div id="editor-recovery" hidden={tab !== "recovery"}><RecoveryPanel active={tab === "recovery"} anime={allAnime} collections={allCollections} refresh={refresh} onDraft={(entity,id)=>{setDraftSession(s=>s+1);if(entity === "anime"){const saved=anime.find(a=>a.id===id);const next=saved?formFromAnime(saved):{...blankAnime(),id};setForm(next);setBaseline(next);setTab("anime");}else if(entity === "collections"){const saved=editableCollections.find(c=>c.id===id);const next=saved??{id,slug:"",title:"",description:"",eyebrow:"",coverImageUrl:"",sortOrder:0,isPublished:false,revision:0};setCollectionForm(next);setCollectionBaseline(next);setTab("collections");}else setTab("site");}} /></div>
      <div id="editor-site" hidden={tab !== "site"}><section className="admin-panel max-w-3xl"><SectionTitle title="Site copy">Edit your introduction and the words around your archive.</SectionTitle><form onSubmit={event=>event.preventDefault()} className="grid gap-5">
        {([ ["homeTitle", "Homepage and footer title"], ["archiveLabel", "Collection menu heading"], ["aboutTitle", "About title"], ["footerText", "Footer text"] ] as const).map(([key, label]) => <Field key={key} label={label} value={settingsForm[key]} onChange={(value) => { setSettingsDirty(true); setSettingsForm({ ...settingsForm, [key]: value }); }} />)}
        <TextArea label="About body" value={settingsForm.aboutBody} onChange={(aboutBody) => { setSettingsDirty(true); setSettingsForm({ ...settingsForm, aboutBody }); }} /><DraftBar onPublishing={setPublishing} key={draftSession+":"+"site:"+settings.revision} entity="site_settings" id="true" account={email} payload={settingsPayload(settingsForm)} baseRevision={settings.revision??1} dirty={settingsDirty} onRestore={p=>{setSettingsForm(restoreSettings(settingsForm,p));setSettingsDirty(true);}} onPublished={async()=>{await published();setSettingsDirty(false);}} />
      </form></section></div>
      <div id="editor-account" hidden={tab !== "account"}><PasswordSettings email={email} busy={busy} runAction={runAction} /></div>
    </fieldset>{signOutOpen && <SignOutDialog onCancel={() => setSignOutOpen(false)} onConfirm={() => { setSignOutOpen(false); void runAction("Signing out…", "Signed out.", async () => { const result = await supabase?.auth.signOut(); if (result?.error) throw result.error; }); }} />}<SaveToast notice={notice} onDismiss={dismissNotice} />
    {confirmation&&<ConfirmDialog title={confirmation.title} onCancel={()=>setConfirmation(null)} onConfirm={()=>{const action=confirmation.action;setConfirmation(null);action();}}>Published revisions remain in history. Drafts can be recovered from Drafts &amp; Trash.</ConfirmDialog>}
    </div>
  </AdminShell>;
}

function AdminShell({ children }: { children: ReactNode }) {
  return <main className="studio min-h-screen px-4 py-6 text-zinc-100 sm:px-8 sm:py-8"><div className="mx-auto max-w-7xl">{children}</div></main>;
}
