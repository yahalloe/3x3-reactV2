import { NoteIdeas } from "../components/admin/NoteIdeas";
import { PasskeySettings, supportsPasskeys, passkeyError } from "../components/admin/PasskeySettings";
import {EntryPreview, PosterFan} from "../components/admin/EntryPreview";
import {usePublicationStatus} from "../components/admin/PublicationStatus";
import {SiteNavigation} from "../components/SiteNavigation";
import {Mark} from "../components/ArchiveIcon";
import {label} from "../lib/archiveLabels";
import "../styles/studio.css";
import {preferredCover} from "../lib/covers";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { type Anime, type Collection, useContent } from "../content/ContentProvider";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { animeImportFields } from "../lib/jikan";
import { draftPosition, collectionPositions, firstFreePosition, positionIsAvailable } from "../lib/adminModel";
import { JikanAnimePicker } from "../components/JikanAnimePicker";
import { ShowLibrary } from "../components/admin/ShowLibrary";
import { editorTick } from "../lib/editorHaptics";
import { Cover, Field, PositionPicker, SaveToast, SectionTitle, TextArea, type SaveNotice } from "../components/admin/EditorControls";
import { DraftBar } from "../components/admin/DraftBar";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { RecoveryPanel } from "../components/admin/RecoveryPanel";
import { animePayload, restoreAnime, collectionPayload, restoreCollection, settingsPayload, restoreSettings, type AnimeForm } from "../lib/editorPayloads";
import { SignOutDialog } from "../components/admin/SignOutDialog";
import { PasswordSettings } from "../components/admin/PasswordSettings";
import { ArtworkPicker } from "../components/admin/ArtworkPicker";


const preview = import.meta.env.DEV && import.meta.env.MODE === "studio";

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
  { id: "recovery", label: "Drafts" }, { id: "site", label: "Site" }, { id: "account", label: "Account" },
];
const blankAnime = (collectionId = "", sortOrder = -1): AnimeForm => ({ id: crypto.randomUUID(), collectionId, slug: "", title: "", cardImageUrl: "", detailImageUrl: "", synopsis: "", streamingProviders: [], sortOrder, isPublished: false, editorNote: "", revision: 0 });
const formFromAnime = (entry: Anime): AnimeForm => ({ editorNote: typeof entry.editorNote === "string" ? entry.editorNote : "", revision: entry.revision, id: entry.id, collectionId: entry.collectionId, slug: entry.slug, title: entry.title, cardImageUrl: preferredCover(entry.slug,entry.cardImageUrl,entry.artworkLocked)??entry.cardImageUrl, detailImageUrl: preferredCover(entry.slug,entry.detailImageUrl,entry.artworkLocked)??entry.detailImageUrl, synopsis: entry.synopsis, streamingProviders: entry.streamingProviders, sortOrder: entry.sortOrder, isPublished: entry.isPublished, artworkLocked: entry.artworkLocked ?? false, focalX: entry.focalX ?? 50, focalY: entry.focalY ?? 50 });

export function Admin() {
  useEffect(() => { document.title = "Studio · Yahallo"; }, []);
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

  if (account !== null) return <AdminWorkspace email={account} />;
  return <AdminShell><section className="admin-panel studio-login mx-auto max-w-md">
    <h1>Archive <Mark>studio</Mark></h1><p className="studio-caption">Sign in to manage your shows and collections.</p>
    {!isSupabaseConfigured ? <p className="text-sm text-zinc-400">Configure Supabase in .env.local and restart the dev server.</p> : checking ? <p role="status">Checking editor access…</p> : <form onSubmit={signIn} className="grid gap-5">
      {supportsPasskeys && <>
        <button type="button" disabled={signingIn} className="admin-button" onClick={()=>void signIn()}>Sign in with passkey</button>
        <p className="text-center text-sm text-zinc-400">Or use your password</p>
      </>}
      <Field label="Email" type="email" autoComplete="username" value={email} onChange={setEmail} /><Field label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
      <button disabled={signingIn} className="editor-secondary-button">{signingIn ? "Signing in…" : "Sign in"}</button>
    </form>}{error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
  </section></AdminShell>;
}

function newPlacement(collections: Collection[], anime: Anime[], preferred?:string) {
  const available = (id:string) => firstFreePosition(anime.filter(a=>a.collectionId===id));
  const shelf = collections.find(c=>c.id===preferred && c.isPublished && available(c.id)>=0)
    ?? collections.find(c=>c.isPublished && available(c.id)>=0) ?? collections[0];
  return { collectionId:shelf?.id ?? "", sortOrder:shelf ? available(shelf.id) : -1 };
}

function AdminWorkspace({ email }: { email: string }) {
  const { anime: allAnime, collections: allCollections, settings, refresh, error: contentError } = useContent();
  const anime=allAnime.filter(a=>!a.deletedAt), collections=allCollections.filter(c=>!c.deletedAt);
  const [draftSaved,setDraftSaved]=useState(true);
  const [publishing,setPublishing]=useState(false);
  const [draftSession,setDraftSession]=useState({home:0,anime:0, collections:0, site_settings:0});
  const [confirmation,setConfirmation]=useState<{title:string;action:()=>void}|null>(null);
  const home = collections.find(c=>c.slug==="favorites" && c.revision);
  const [intro,setIntro] = useState<{text:string;revision:number}|null>(null);
  const editableCollections = collectionPositions(collections);
  const [editing, setEditing] = useState(false);
  const libraryScroll = useRef(0);
  const stepNav = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>("anime");
  const [step, setStep] = useState<"details" | "artwork" | "placement" | "preview">("details");
  const goToStep = (next: typeof step) => {
    setStep(next);
    requestAnimationFrame(() => stepNav.current?.closest("form")?.scrollIntoView({ block: "start" }));
  };
  const [form, setForm] = useState<AnimeForm>(() => ({...blankAnime(), ...newPlacement(collections,anime)}));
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
  const publication = usePublicationStatus();
  const published = async (visible=true) => {
    void publication.rebuild();
    await refresh();
    setNotice({kind:"success",message:visible?"Changes saved to the archive.":"Hidden from the archive."});
    try { localStorage.setItem("archive:published:changed",String(Date.now())); } catch { /* Optional cross-tab signal */ }
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  const existing = anime.some((entry) => entry.id === form.id);
  const collectionEntries = anime.filter((entry) => entry.collectionId === form.collectionId);
  const destination = collections.find(c => c.id === form.collectionId);
  const canPlace = !!destination && positionIsAvailable(collectionEntries, form.sortOrder, form.id);

  const hasSpace = firstFreePosition(collectionEntries,form.id) >= 0;
  const blocker = !form.title.trim() ? {label:"Add title", step:"details", hint:"Find a show or enter its title."}
    : !form.cardImageUrl.trim() ? {label:"Add artwork", step:"artwork", hint:"Choose a cover image."}
    : !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug) ? {label:"Edit URL", step:"details", hint:"Use lowercase letters, numbers and hyphens for the URL slug."}
    : !destination?.isPublished ? {label:"Choose collection", step:"placement", hint:"Choose a public collection or publish one in Collections."}
    : !canPlace && hasSpace ? {label:"Choose spot", step:"placement", hint:"That spot is unavailable. Pick another spot below."}
    : !canPlace ? {label:"Choose collection", step:"placement", hint:"Pick a collection with a free spot."}
    : null;
  const fixBlocker = () => {
    if (!blocker) return;
    goToStep(blocker.step as typeof step);
    requestAnimationFrame(() => {
      const form = document.querySelector("#editor-anime form");
      const control = blocker.step === "placement" ? form?.querySelector("select")
        : blocker.step === "artwork" ? document.querySelector("#editor-anime .artwork-step input")
        : blocker.label === "Edit URL" ? form?.querySelector(".entry-form label:last-of-type input")
        : form?.querySelector(".catalog-search input")?.closest("details[open]")?.querySelector("input") ?? form?.querySelector(".editor-label input");
      if (control instanceof HTMLElement) control.focus();
    });
  };
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (!settingsDirty) setSettingsForm(settings); }, [settings, settingsDirty]);
  useEffect(() => {
    if (!dirty && !collections.some((entry) => entry.id === form.collectionId) && collections[0]) {
      const updated = { ...form, ...newPlacement(collections,anime) };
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
    libraryScroll.current = window.scrollY;
    if(dirty && !draftSaved){setNotice({kind:"error",message:"Wait for “Draft saved” before switching shows."});return;}
    editorTick();
    setEditing(true);
    if (next.id !== form.id || !dirty) {
      setForm(next);
      setBaseline(next);
    }
    goToStep("details");
    requestAnimationFrame(()=>stepNav.current?.closest("form")?.focus({preventScroll:true}));
  };
  const backToLibrary = () => {
    if (dirty && !draftSaved) {
      setNotice({kind:"error",message:"Wait for “Draft saved” before leaving this show."});
      return;
    }
    editorTick();
    setEditing(false);
    requestAnimationFrame(()=>{
      const target = document.querySelector<HTMLElement>('.library-posters [data-show-id="'+CSS.escape(form.id)+'"]')
        ?? document.querySelector<HTMLElement>(".library-heading button");
      target?.focus({preventScroll:true});
      window.scrollTo({top:libraryScroll.current,behavior:"instant"});
    });
  };
  const newAnime = () => replaceDraft({...blankAnime(), ...newPlacement(collections,anime,form.collectionId)});
  const deleteAnime = () => {
    if(!existing)return;
    setConfirmation({title:`Move ${form.title} to Trash?`, action:()=>{
    void runAction("Moving to Trash…", "Anime moved to Trash. You can restore it.", async () => {
      if (!supabase) throw new Error("The content service is not configured.");
      const result = await supabase.from("anime").update({deleted_at:new Date().toISOString(),is_published:false}).eq("id", form.id).eq("revision",form.revision??1).select("id").single();
      if (result.error) throw result.error;
      const next = blankAnime(form.collectionId, form.sortOrder); setForm(next); setBaseline(next); setStep("details"); setEditing(false); await published(false);
    }); }});
  };
  const chooseCollection = (next: Collection) => {
    const apply=()=>{setCollectionForm(next);setCollectionBaseline(next);};
    if(JSON.stringify(collectionForm)!==JSON.stringify(collectionBaseline)){setConfirmation({title:"Switch collection? Your saved draft will remain available.",action:apply});return;}apply();
  };
  const catalogPicker = <details key={form.id} open={!existing} className="import-panel">
    <summary>{existing ? "Replace from catalog" : "Find a show"}</summary>
    <JikanAnimePicker onSelect={entry=>setForm(current=>({...current,...animeImportFields(entry),artworkLocked:false,focalX:50,focalY:50}))}/>
  </details>;
  return <AdminShell>
    {publishing&&<p role="status" className="mb-4 text-coral-200">Publishing… Please keep this page open.</p>}
    <div inert={publishing}>
    <header className="studio-header">
      <h1>Archive <Mark>studio</Mark></h1>
      {preview ? <span className="local-badge">Local preview</span> : <button type="button" className="editor-secondary-button" disabled={busy||publishing} onClick={() => setSignOutOpen(true)}>Sign out</button>}
    </header>
    <nav aria-label="Editor sections" className="studio-tabs">
      {tabs.map((item) => <button key={item.id} type="button" aria-current={tab === item.id ? "page" : undefined} aria-controls={`editor-${item.id}`} disabled={busy} onClick={() => {
        if(item.id==="recovery" && dirty && !draftSaved && tab==="anime"){
          setNotice({kind:"error",message:"Wait for the draft to finish saving before opening Drafts."});
          return;
        }
        if (item.id==="anime" && tab==="anime" && editing) {backToLibrary();return;}
        setTab(item.id);window.scrollTo({top:0,behavior:"instant"});}} className={`flex min-w-fit items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${tab === item.id ? "bg-coral-300 text-zinc-950" : "text-zinc-400 hover:bg-white/5 hover:text-white"}`}><svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true"><path d={tabPaths[item.id]}/></svg><span>{item.label}</span></button>)}
    </nav>
    {publication.banner}
    {contentError && <p role="alert" className="mb-4 rounded-xl bg-amber-400/10 p-3 text-sm text-amber-200">Content could not be refreshed: {contentError}</p>}
    <fieldset disabled={busy||publishing} className="min-w-0">
      <div id="editor-anime" hidden={tab !== "anime"}>
        <div hidden={editing}>
          <ShowLibrary anime={anime} collections={collections} draftId={dirty ? form.id : undefined}
            onSelect={entry=>replaceDraft(formFromAnime(entry))} onNew={newAnime}/>
        </div>
        <div hidden={!editing} className="show-workspace">
          <form tabIndex={-1} aria-label={existing ? "Edit show" : "Add a show"} onSubmit={event=>event.preventDefault()} className="admin-panel min-w-0 p-0!">
            <div className="show-return">
              <button type="button" className="editor-text-button" onClick={backToLibrary}>← All shows</button>
              {existing && destination && form.sortOrder >= 0 && <button type="button" onClick={()=>{editorTick();goToStep("placement");}}>{label(destination)} · Spot {form.sortOrder+1}</button>}
            </div>
            <div className="entry-title">
              {existing && <button type="button" className="edit-cover" aria-label="Change cover" onClick={()=>{editorTick();goToStep("artwork");}}>
                <Cover src={form.cardImageUrl} title=""/>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m4 16 12-12 4 4-12 12H4zM14 6l4 4"/></svg>
              </button>}
              <h2>{existing ? form.title || baseline.title : "Add a show"}</h2>
              {!existing && !form.cardImageUrl && <PosterFan library={anime}/>}
              <span className="show-state">{baseline.isPublished ? "Published" : existing ? "Hidden" : "Private draft"}</span>
            </div>
            <div ref={stepNav} className="studio-steps">{(["details", "artwork", "placement", "preview"] as const).map(item =>
              <button type="button" key={item} aria-pressed={step === item} onClick={() => {editorTick();goToStep(item);}}>{item[0].toUpperCase()+item.slice(1)}</button>
            )}</div>
            <div className="grid gap-5 p-5">
              <div hidden={step !== "details"} className="entry-form"><div className="grid gap-4">
                {!existing && catalogPicker}
                <Field label="Title" value={form.title} onChange={(title) => {
                  const slug = (s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
                  setForm({ ...form, title, ...(!existing && form.slug===slug(form.title) ? {slug:slug(title)} : {}) });
                }} required={false} />

                <TextArea label="Archive note" placeholder="What made this one stay with you?" rows={4} value={form.editorNote} onChange={(editorNote)=>setForm({...form,editorNote})} />
                <NoteIdeas slug={form.slug} note={form.editorNote} update={editorNote=>setForm({...form,editorNote})}/>
                <TextArea label="Synopsis" rows={3} value={form.synopsis} onChange={(synopsis) => setForm({ ...form, synopsis })} />
                <Field label="URL slug" value={form.slug} onChange={(slug) => setForm({ ...form, slug })} required={false} />
                {existing ? catalogPicker : <button type="button" className="editor-secondary-button" onClick={() => goToStep("artwork")}>Choose artwork →</button>}
              </div><EntryPreview form={form} shelf={destination} library={anime}/></div>
              {step === "artwork" && <div className="artwork-step grid gap-4">
                <ArtworkPicker key={`${form.id}:${form.slug}`} slug={form.slug} title={form.title} value={form} onChange={(patch) => setForm((current) => ({ ...current, ...patch }))} />
                <Field label="Card image URL" value={form.cardImageUrl} onChange={(cardImageUrl) => setForm({ ...form, cardImageUrl, artworkLocked:true, detailImageUrl:form.detailImageUrl===form.cardImageUrl?cardImageUrl:form.detailImageUrl })} required={false} />
                <Field label="Detail image URL" value={form.detailImageUrl} onChange={(detailImageUrl) => setForm({ ...form, detailImageUrl, artworkLocked:true })} required={false} />
                <button type="button" className="editor-secondary-button justify-self-end" onClick={() => goToStep("placement")}>Edit placement →</button>
              </div>}
              {step === "placement" && <>
                <label className="editor-label">Collection<select className="admin-input mt-1.5" value={form.collectionId} onChange={(event) => { const collectionId = event.target.value; setForm({ ...form, collectionId, sortOrder: firstFreePosition(anime.filter((entry) => entry.collectionId === collectionId), form.id) }); }}><option value="" disabled>Select a collection</option>{collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.title}{collection.isPublished ? "" : " (hidden)"} · {anime.filter(show => show.collectionId === collection.id).length}/9</option>)}</select></label>
                {!canPlace && <p className="text-sm text-amber-200">{hasSpace ? "Select an open spot below." : "This collection is full. Choose another collection."}</p>}
                {destination && <PositionPicker cover={form.cardImageUrl} items={collectionEntries.map((entry) => ({ ...entry, image: entry.cardImageUrl }))} currentId={form.id} value={form.sortOrder} onChange={(sortOrder) => setForm({ ...form, sortOrder })} />}
                <div className="flex flex-wrap gap-5 border-t border-white/10 pt-4">{(["netflix", "crunchyroll"] as const).map((provider) => <label key={provider} className="flex items-center gap-2 text-sm capitalize"><input type="checkbox" checked={form.streamingProviders.includes(provider)} onChange={() => setForm({ ...form, streamingProviders: form.streamingProviders.includes(provider) ? form.streamingProviders.filter((item) => item !== provider) : [...form.streamingProviders, provider] })} />{provider}</label>)}</div>
                <button type="button" className="editor-secondary-button" onClick={()=>goToStep("preview")}>Preview show</button>
              </>}
                {step === "preview" && <EntryPreview expanded form={form} shelf={destination} library={anime}/>}
            </div>
            {existing && <div className="studio-trash"><button type="button" className="text-sm text-red-300" onClick={deleteAnime}>Move to Trash</button></div>}
            <div className="studio-save"><DraftBar onPublishing={setPublishing} key={draftSession.anime+":"+form.id+":"+form.revision} entity="anime" id={form.id} account={email} payload={animePayload(form)} baseRevision={form.revision??0} dirty={dirty} onRestore={p=>{
                const draft = restoreAnime(form,p);
                const entries = anime.filter(a=>a.collectionId===draft.collectionId);
                const sortOrder = draftPosition(entries,draft.sortOrder,draft.id);
                setForm({...draft,sortOrder});
                if(sortOrder!==draft.sortOrder) goToStep("placement");
              }}
              show={{
                saved: setDraftSaved,
                published: baseline.isPublished,
                destination: destination ? label(destination) : "",
                position: form.sortOrder + 1,
                blocker, fixBlocker,
                changePlacement: () => goToStep("placement"),
              }}
              onPublished={async(revision, visible=true)=>{
                const next={...form,revision,isPublished:visible};
                setForm(next);setBaseline(next);await published(visible);
              }} /></div>
          </form>
        </div>
      </div>
      <div id="editor-collections" hidden={tab !== "collections"}>
        <section className="admin-panel"><div className="mb-5 flex items-start justify-between gap-4"><SectionTitle title="Collections">Choose a shelf to edit, or create a new one.</SectionTitle><button type="button" className="editor-secondary-button" onClick={() => chooseCollection({ id: crypto.randomUUID(), slug: "", title: "", eyebrow: "Genre collection", description: "", coverImageUrl: "", sortOrder: firstFreePosition(editableCollections), isPublished: false, revision: 0 })}>+ New collection</button></div>
          <div className="mb-6 flex gap-3 overflow-x-auto pb-2">{editableCollections.map((entry) => <button type="button" key={entry.id} aria-pressed={collectionForm?.id === entry.id} onClick={() => chooseCollection(entry)} className={`flex min-w-48 items-center gap-3 rounded-xl border p-3 text-left ${collectionForm?.id === entry.id ? "border-coral-300/50 bg-coral-300/10" : "border-white/10 hover:bg-white/5"}`}><Cover src={entry.coverImageUrl} title="" className="h-12 w-12 rounded-lg" /><span className="text-sm font-semibold">{entry.title}</span></button>)}</div>
          {collectionForm && <form onSubmit={event=>event.preventDefault()} className="grid gap-6 lg:grid-cols-[1fr_320px]"><div className="grid gap-4"><Field label="Title" value={collectionForm.title} onChange={(title) => setCollectionForm({ ...collectionForm, title })} /><Field label="URL slug" value={collectionForm.slug} onChange={(slug) => setCollectionForm({ ...collectionForm, slug })} /><Field label="Eyebrow" value={collectionForm.eyebrow} onChange={(eyebrow) => setCollectionForm({ ...collectionForm, eyebrow })} /><TextArea label="Description" rows={3} value={collectionForm.description} onChange={(description) => setCollectionForm({ ...collectionForm, description })} /><Field label="Cover image URL" value={collectionForm.coverImageUrl} onChange={(coverImageUrl) => setCollectionForm({ ...collectionForm, coverImageUrl })} /></div><div className="grid content-start gap-5"><PositionPicker cover={collectionForm.coverImageUrl} items={editableCollections.map((entry) => ({ ...entry, image: entry.coverImageUrl }))} currentId={collectionForm.id} value={collectionForm.sortOrder} onChange={(sortOrder) => setCollectionForm({ ...collectionForm, sortOrder })} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={collectionForm.isPublished} onChange={(event) => setCollectionForm({ ...collectionForm, isPublished: event.target.checked })} />Published</label><DraftBar onPublishing={setPublishing} key={draftSession.collections+":"+collectionForm.id+":"+collectionForm.revision} entity="collections" id={collectionForm.id} account={email} payload={collectionPayload(collectionForm)} baseRevision={collectionForm.revision??0} dirty={JSON.stringify(collectionForm)!==JSON.stringify(collectionBaseline)} onRestore={p=>setCollectionForm(restoreCollection(collectionForm,p))} validate={()=>collectionForm.slug==="favorites"?"The homepage slug is reserved.":!positionIsAvailable(editableCollections,collectionForm.sortOrder,collectionForm.id)?"Choose an available position.":null} onPublished={async(revision)=>{const next={...collectionForm,revision};setCollectionForm(next);setCollectionBaseline(next);await published(collectionForm.isPublished);}} /></div></form>}
        </section>
      </div>
      <div id="editor-recovery" hidden={tab !== "recovery"}><RecoveryPanel active={tab === "recovery"} anime={allAnime} collections={allCollections} refresh={refresh} onDraft={(entity,id)=>{
        if(entity==="collections" && id===home?.id){
          setIntro(null);
          setDraftSession(s=>({...s,home:s.home+1}));
          setTab("site");
          window.scrollTo(0,0);
          return;
        }
        setDraftSession(s=>({...s,[entity]:s[entity]+1}));window.scrollTo(0,0);if(entity === "anime"){const saved=anime.find(a=>a.id===id);const next=saved?formFromAnime(saved):{...blankAnime(),id};setForm(next);setBaseline(next);setStep("details");setEditing(true);setTab("anime");}else if(entity === "collections"){const saved=editableCollections.find(c=>c.id===id);const next=saved??{id,slug:"",title:"",description:"",eyebrow:"",coverImageUrl:"",sortOrder:0,isPublished:false,revision:0};setCollectionForm(next);setCollectionBaseline(next);setTab("collections");}else setTab("site");}} /></div>
      <div id="editor-site" hidden={tab !== "site"}>
        {home && <section className="admin-panel max-w-3xl mb-5 grid gap-4">
          <SectionTitle title="Main 3×3">This introduction appears above the first collection on desktop and mobile.</SectionTitle>
          <TextArea label="Main 3×3 description" rows={4} value={intro?.text ?? home.description}
            onChange={text=>setIntro({text,revision:intro?.revision ?? home.revision!})} />
          <DraftBar key={draftSession.home+":"+home.id+":"+(intro?.revision ?? home.revision)}
            entity="collections" id={home.id} account={email}
            payload={{description:intro?.text ?? home.description}}
            baseRevision={intro?.revision ?? home.revision!}
            dirty={intro!==null && intro.text!==home.description}
            onRestore={p=>setIntro({text:String(p.description ?? home.description),revision:home.revision!})}
            onPublishing={setPublishing}
            onPublished={async()=>{await published();setIntro(null);}} />
        </section>}
        <section className="admin-panel max-w-3xl"><SectionTitle title="Site text">Edit the homepage title, menu, footer and About page.</SectionTitle><form onSubmit={event=>event.preventDefault()} className="grid gap-5">
        {([ ["homeTitle", "Homepage title"], ["archiveLabel", "Collection menu heading"], ["aboutTitle", "About title"], ["footerText", "Footer text"] ] as const).map(([key, label]) => <Field key={key} label={label} value={settingsForm[key]} onChange={(value) => { setSettingsDirty(true); setSettingsForm({ ...settingsForm, [key]: value }); }} />)}
        <TextArea label="About body" value={settingsForm.aboutBody} onChange={(aboutBody) => { setSettingsDirty(true); setSettingsForm({ ...settingsForm, aboutBody }); }} /><DraftBar onPublishing={setPublishing} key={draftSession.site_settings+":site:"+settingsForm.revision} entity="site_settings" id="true" account={email} payload={settingsPayload(settingsForm)} baseRevision={settingsForm.revision??1} dirty={settingsDirty} onRestore={p=>{setSettingsForm(restoreSettings(settingsForm,p));setSettingsDirty(true);}} onPublished={async()=>{await published();setSettingsDirty(false);}} />
      </form></section></div>
      <div id="editor-account" hidden={tab !== "account"}>{preview ? <section className="admin-panel max-w-3xl"><h2>Local preview</h2><p>Account changes are disabled. Entries reset when the preview server restarts.</p></section> : <>{tab==="account" && <PasskeySettings />}<PasswordSettings email={email} busy={busy} runAction={runAction} /></>}</div>
    </fieldset>{signOutOpen && <SignOutDialog onCancel={() => setSignOutOpen(false)} onConfirm={() => { setSignOutOpen(false); void runAction("Signing out…", "Signed out.", async () => { const result = await supabase?.auth.signOut(); if (result?.error) throw result.error; }); }} />}<SaveToast notice={notice} onDismiss={dismissNotice} />
    {confirmation&&<ConfirmDialog title={confirmation.title} onCancel={()=>setConfirmation(null)} onConfirm={()=>{const action=confirmation.action;setConfirmation(null);action();}}>Published revisions remain in history. Drafts can be recovered from Drafts.</ConfirmDialog>}
    </div>
  </AdminShell>;
}

function AdminShell({ children }: { children: ReactNode }) {
  return <div className="studio"><div className="archive"><SiteNavigation studio /></div><main className="studio-body">{children}</main></div>;
}
