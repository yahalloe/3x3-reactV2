import { PasskeySettings, supportsPasskeys, passkeyError } from "../components/admin/PasskeySettings";
import { PosterFan } from "../components/admin/EntryPreview";
import { usePublicationStatus } from "../components/admin/PublicationStatus";
import { SiteNavigation } from "../components/SiteNavigation";
import { Mark } from "../components/ArchiveIcon";
import { label } from "../lib/archiveLabels";
import "../styles/studio.css";
import { preferredCover } from "../lib/covers";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { type Anime, type Collection, useContent } from "../content/ContentProvider";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { draftPosition, firstFreePosition, positionIsAvailable } from "../lib/adminModel";
import { ShowLibrary } from "../components/admin/ShowLibrary";
import { ShowForm, showSteps, type ShowStep } from "../components/admin/ShowForm";
import type { ShelfMove } from "../components/admin/ShelfBoard";
import { CollectionsPanel } from "../components/admin/CollectionsPanel";
import { SitePanel } from "../components/admin/SitePanel";
import { hapticTick } from "../lib/haptics";
import { Cover, Field, SaveToast, type SaveNotice } from "../components/admin/EditorControls";
import { DraftBar, type DraftHandle } from "../components/admin/DraftBar";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { RecoveryPanel } from "../components/admin/RecoveryPanel";
import { animePayload, restoreAnime, type AnimeForm } from "../lib/editorPayloads";
import { arrangeShelf, errorMessage, listDrafts, type Entity, type SavedDraft } from "../lib/editorDrafts";
import { SignOutDialog } from "../components/admin/SignOutDialog";
import { PasswordSettings } from "../components/admin/PasswordSettings";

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

/**
 * Studio after sign-in. The address decides what is open, so Back, refresh and bookmarks work:
 * /admin is the library, ?show= opens a show by slug or draft id, and ?tab= opens another section.
 */
function AdminWorkspace({ email }: { email: string }) {
  const { anime: allAnime, collections: allCollections, settings, refresh, error: contentError } = useContent();
  const anime = allAnime.filter(a => !a.deletedAt), collections = allCollections.filter(c => !c.deletedAt);
  // Signing in reveals hidden shows, so wait for them before following a link to one.
  const [refreshed, setRefreshed] = useState(false);
  // The built-in catalog has no revisions. It shows until the database answers.
  const loaded = refreshed && collections.some(c => c.revision !== undefined);
  const home = collections.find(c => c.slug === "favorites" && c.revision);

  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const tab = tabs.find(item => item.id === params.get("tab"))?.id ?? "anime";
  const showKey = tab === "anime" ? params.get("show") : null;

  const [step, setStep] = useState<ShowStep>("details");
  const [form, setForm] = useState<AnimeForm>(() => ({...blankAnime(), ...newPlacement(collections,anime)}));
  const [baseline, setBaseline] = useState(form);
  // Bumped to make a section read its draft from the database again.
  const [session, setSession] = useState({ anime:0, collections:0, site_settings:0 });
  const [openCollection, setOpenCollection] = useState<string>();
  const [savedDrafts, setSavedDrafts] = useState<SavedDraft[] | null>(null);
  const [arranging, setArranging] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [notice, setNotice] = useState<SaveNotice | null>(null);
  const dismissNotice = useCallback(() => setNotice(null), []);
  const publication = usePublicationStatus();

  const working = useRef(false);
  const formElement = useRef<HTMLFormElement>(null);
  const libraryScroll = useRef(0);
  const shelfTarget = useRef<string | null>(null);
  const showBar = useRef<DraftHandle>(null);
  const collectionBar = useRef<DraftHandle>(null);
  const siteBar = useRef<DraftHandle>(null);
  const introBar = useRef<DraftHandle>(null);

  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  const existing = anime.some(entry => entry.id === form.id);
  const target = showKey ? anime.find(entry => entry.slug === showKey || entry.id === showKey) : undefined;
  const editing = showKey !== null && (target?.id ?? showKey) === form.id;
  const view = editing ? "show" : showKey ? "opening" : tab;

  // A draft of something in Trash comes back when it is restored.
  const trashed = new Set([...allAnime, ...allCollections].filter(item => item.deletedAt).map(item => item.id));
  const drafts = (savedDrafts ?? []).filter(draft => !trashed.has(draft.entity_id));
  const reloadDrafts = useCallback(async () => {
    try { setSavedDrafts(await listDrafts()); }
    catch { setSavedDrafts(current => current ?? []); }
  }, []);

  const collectionEntries = anime.filter(entry => entry.collectionId === form.collectionId);
  const destination = collections.find(c => c.id === form.collectionId);
  const place = destination && form.sortOrder >= 0 ? `${label(destination)} · Spot ${form.sortOrder + 1}` : "";
  const canPlace = !!destination && positionIsAvailable(collectionEntries, form.sortOrder, form.id);
  const hasSpace = firstFreePosition(collectionEntries,form.id) >= 0;
  const blocker: { label: string; step: ShowStep; hint: string; field: string } | null =
    !form.title.trim() ? {label:"Add title", step:"details", hint:"Find a show or enter its title.", field:"details[open] .catalog-search input, input[name=title]"}
    : !form.cardImageUrl.trim() ? {label:"Add artwork", step:"artwork", hint:"Choose a cover image.", field:"input[name=card-image]"}
    : !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug) ? {label:"Edit address", step:"details", hint:"Use lowercase letters, numbers and hyphens in the web address.", field:"input[name=slug]"}
    : !destination?.isPublished ? {label:"Choose collection", step:"placement", hint:"Choose a public collection or publish one in Collections.", field:"select"}
    : !canPlace && hasSpace ? {label:"Choose spot", step:"placement", hint:"That spot is unavailable. Pick another spot below.", field:"select"}
    : !canPlace ? {label:"Choose collection", step:"placement", hint:"Pick a collection with a free spot.", field:"select"}
    : null;

  const goToStep = (next: ShowStep) => {
    setStep(next);
    requestAnimationFrame(() => formElement.current?.scrollIntoView({ block: "start" }));
  };
  const fixBlocker = () => {
    if (!blocker) return;
    goToStep(blocker.step);
    requestAnimationFrame(() => formElement.current?.querySelector<HTMLElement>(blocker.field)?.focus());
  };

  const load = useCallback((next: AnimeForm) => {
    setForm(next);
    setBaseline(next);
    setStep("details");
  }, []);
  const flushShow = useCallback(async () => {
    if (!showBar.current || await showBar.current.flush()) return true;
    setNotice({ kind: "error", message: "Your last changes aren’t saved yet. Open that show and retry the save first." });
    return false;
  }, []);
  const openShow = async (next: AnimeForm, key: string) => {
    hapticTick();
    libraryScroll.current = window.scrollY;
    if (next.id !== form.id || !dirty) {
      if (!(await flushShow())) return;
      load(next);
    }
    void navigate("/admin?show=" + encodeURIComponent(key), { state: { library: true } });
  };
  const newShow = (collectionId = form.collectionId) => {
    const next = {...blankAnime(), ...newPlacement(collections,anime,collectionId)};
    void openShow(next, next.id);
  };
  const backToLibrary = () => {
    hapticTick();
    if (location.state?.library) void navigate(-1);
    else void navigate("/admin", { replace: true });
  };
  const leaveShow = () => {
    load({...blankAnime(), ...newPlacement(collections,anime)});
    void navigate("/admin", { replace: true });
  };

  // Follow the address after Back, Forward, a refresh or a bookmark.
  useEffect(() => {
    if (!showKey || editing || !loaded) return;
    let active = true;
    const open = async (next: AnimeForm) => {
      if (await flushShow()) { if (active) load(next); }
      else if (active) void navigate("/admin", { replace: true });
    };
    if (target) void open(formFromAnime(target));
    else if (!savedDrafts) return;
    else if (savedDrafts.some(draft => draft.entity === "anime" && draft.entity_id === showKey)) void open({ ...blankAnime(), id: showKey });
    else void navigate("/admin", { replace: true });
    return () => { active = false; };
  }, [showKey, editing, loaded, target, savedDrafts, flushShow, load, navigate]);

  const previousView = useRef(view);
  useLayoutEffect(() => {
    const before = previousView.current;
    previousView.current = view;
    if (before === view) return;
    if (view === "show") {
      formElement.current?.scrollIntoView({ block: "start", behavior: "instant" });
      formElement.current?.focus({ preventScroll: true });
    } else if (view === "anime" && before === "show") {
      const shelf = shelfTarget.current && document.querySelector(`[data-shelf-id="${CSS.escape(shelfTarget.current)}"]`);
      shelfTarget.current = null;
      const poster = document.querySelector<HTMLElement>(`.library-posters [data-show-id="${CSS.escape(form.id)}"]`)
        ?? document.querySelector<HTMLElement>(".library-heading button");
      poster?.focus({ preventScroll: true });
      if (shelf) shelf.scrollIntoView({ block: "start", behavior: "instant" });
      else window.scrollTo({ top: libraryScroll.current, behavior: "instant" });
    } else if (view !== "opening") window.scrollTo({ top: 0, behavior: "instant" });
  }, [view, form.id]);

  useEffect(() => { document.title = (view === "show" && form.title ? form.title + " · " : "") + "Studio · Yahallo"; }, [view, form.title]);
  useEffect(() => { void refresh().then(() => setRefreshed(true)); }, [refresh]);
  // Lists of drafts include whatever was typed a moment ago.
  useEffect(() => {
    if (view === "show") return;
    void Promise.all([showBar, collectionBar, siteBar, introBar].map(bar => bar.current?.flush())).then(reloadDrafts);
  }, [view, reloadDrafts]);
  useEffect(() => {
    if (!dirty && !collections.some(entry => entry.id === form.collectionId) && collections[0]) {
      const updated = { ...form, ...newPlacement(collections,anime) };
      setForm(updated); setBaseline(updated);
    }
  }, [anime, collections, dirty, form]);
  useEffect(() => {
    const save = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "s" || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      const bars = view === "show" ? [showBar] : view === "collections" ? [collectionBar] : view === "site" ? [siteBar, introBar] : [];
      for (const bar of bars) void bar.current?.flush();
    };
    window.addEventListener("keydown", save);
    return () => window.removeEventListener("keydown", save);
  }, [view]);

  const runAction = async (saving: string, success: string, action: () => Promise<void>) => {
    if (working.current) return;
    working.current = true; setBusy(true); setNotice({ kind: "saving", message: saving });
    try { await action(); setNotice(success ? { kind: "success", message: success } : null); }
    catch (cause) { setNotice({ kind: "error", message: errorMessage(cause) }); }
    finally { working.current = false; setBusy(false); }
  };
  const published = async () => {
    void publication.rebuild();
    await Promise.all([refresh(), reloadDrafts()]);
    try { localStorage.setItem("archive:published:changed",String(Date.now())); } catch { /* Optional cross-tab signal */ }
  };
  const moveToTrash = () => {
    setConfirmTrash(false);
    void runAction("Moving to Trash…", "Moved to Trash. You can restore it from Drafts.", async () => {
      if (!supabase) throw new Error("The content service is not configured.");
      const result = await supabase.from("anime").update({deleted_at:new Date().toISOString(),is_published:false}).eq("id", form.id).eq("revision",form.revision??1).select("id").single();
      if (result.error) throw result.error;
      leaveShow();
      await published();
    });
  };
  const arrange = (collectionId: string | null) => {
    setArranging(collectionId);
    if (!collectionId) return;
    // Bring the whole board and its Save button into view.
    requestAnimationFrame(() => document.querySelector(`[data-shelf-id="${CSS.escape(collectionId)}"]`)?.scrollIntoView({ block: "start" }));
  };
  const saveOrder = (collectionId: string, moves: ShelfMove[]) => {
    hapticTick();
    void runAction("Saving the new order…", "", async () => {
      if (showBar.current && !(await showBar.current.flush())) throw new Error("Your last show changes aren’t saved yet. Open that show and retry the save first.");
      await arrangeShelf(collectionId, moves);
      // The open show may have moved, so read it again the next time it is opened.
      if (moves.some(move => move.id === form.id)) load({...blankAnime(), ...newPlacement(collections,anime)});
      await published();
      setArranging(null);
    });
  };
  const openDraft = (entity: Entity, id: string) => {
    if (entity === "anime") {
      const saved = anime.find(a => a.id === id);
      setSession(s => ({ ...s, anime: s.anime + 1 }));
      load(saved ? formFromAnime(saved) : {...blankAnime(), id});
      void navigate("/admin?show=" + encodeURIComponent(saved?.slug ?? id));
    } else if (entity === "collections" && id !== home?.id) {
      setOpenCollection(id);
      setSession(s => ({ ...s, collections: s.collections + 1 }));
      void navigate("/admin?tab=collections");
    } else {
      setSession(s => ({ ...s, site_settings: s.site_settings + 1 }));
      void navigate("/admin?tab=site");
    }
  };
  // Forget the discarded text in the section that still has it open.
  const draftDiscarded = async (entity: Entity, id: string) => {
    if (entity === "anime") {
      if (id === form.id) load({...blankAnime(), ...newPlacement(collections,anime)});
    } else {
      const section = entity === "collections" && id !== home?.id ? "collections" : "site_settings";
      setSession(s => ({ ...s, [section]: s[section] + 1 }));
    }
    await reloadDrafts();
  };

  const state = dirty ? (baseline.isPublished ? "Unpublished changes" : "Private draft")
    : baseline.isPublished ? "Published" : existing ? "Hidden" : "Private draft";
  return <AdminShell>
    <div inert={publishing}>
    <header className="studio-header">
      <h1>Archive <Mark>studio</Mark></h1>
      {preview ? <span className="local-badge">Local preview</span> : <button type="button" className="editor-secondary-button" disabled={busy||publishing} onClick={() => setSignOutOpen(true)}>Sign out</button>}
    </header>
    <nav aria-label="Editor sections" className="studio-tabs">
      {tabs.map(item => <button key={item.id} type="button" aria-current={tab === item.id ? "page" : undefined} aria-controls={`editor-${item.id}`} disabled={busy} onClick={() => {
        if (item.id === "anime" && editing) backToLibrary();
        else if (item.id === tab) window.scrollTo({ top: 0, behavior: "instant" });
        else void navigate(item.id === "anime" ? "/admin" : "/admin?tab=" + item.id);
      }}><svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true"><path d={tabPaths[item.id]}/></svg><span>{item.label}</span>
        {item.id === "recovery" && drafts.length > 0 && <small aria-hidden="true">{drafts.length}</small>}</button>)}
    </nav>
    {publication.banner}
    {contentError && <p role="alert" className="mb-4 rounded-xl bg-amber-400/10 p-3 text-sm text-amber-200">Content could not be refreshed: {contentError}</p>}
    <fieldset disabled={busy||publishing} className="min-w-0">
      <div id="editor-anime" hidden={tab !== "anime"}>
        {view === "opening" && <p role="status" className="studio-caption">Opening…</p>}
        <div hidden={view !== "anime"}>
          <ShowLibrary anime={anime} collections={collections} drafts={drafts.filter(draft => draft.entity === "anime")} draftId={dirty ? form.id : undefined}
            arranging={arranging} onArrange={arrange} onSaveOrder={saveOrder}
            onSelect={entry => void openShow(formFromAnime(entry), entry.slug)}
            onDraft={id => void openShow({...blankAnime(), id}, id)} onNew={newShow}/>
        </div>
        <div hidden={!editing} className="show-workspace">
          <form ref={formElement} tabIndex={-1} aria-label={existing ? "Edit show" : "Add a show"} onSubmit={event=>event.preventDefault()} className="admin-panel min-w-0 p-0!">
            <div className="show-return">
              <button type="button" className="editor-text-button" onClick={backToLibrary}>← All shows</button>
              {place && <button type="button" onClick={()=>{hapticTick();goToStep("placement");}}>{place}</button>}
            </div>
            <div className="entry-title">
              {existing && <button type="button" className="edit-cover" aria-label="Change cover" onClick={()=>{hapticTick();goToStep("artwork");}}>
                <Cover src={form.cardImageUrl} title=""/>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m4 16 12-12 4 4-12 12H4zM14 6l4 4"/></svg>
              </button>}
              <h2>{existing ? form.title || baseline.title : "Add a show"}</h2>
              {!existing && !form.cardImageUrl && <PosterFan library={anime}/>}
              <span className="show-state">{state}</span>
            </div>
            <div className="studio-steps">{showSteps.map(item =>
              <button type="button" key={item} aria-pressed={step === item} onClick={() => {hapticTick();goToStep(item);}}>{item[0].toUpperCase()+item.slice(1)}</button>
            )}</div>
            <div className="grid gap-5 p-5">
              <ShowForm form={form} published={existing ? baseline : undefined} step={step} anime={anime} collections={collections}
                onChange={patch => setForm(current => ({ ...current, ...patch }))} onStep={goToStep}
                onRearrange={collectionId => { shelfTarget.current = collectionId; setArranging(collectionId); backToLibrary(); }}/>
            </div>
            <div className="show-more-actions">
              {dirty && <button type="button" onClick={() => showBar.current?.discard()}>Discard {existing ? "changes" : "draft"}</button>}
              {baseline.isPublished && !dirty && <button type="button" onClick={() => showBar.current?.unpublish()}>Unpublish</button>}
              {existing && <button type="button" onClick={() => setConfirmTrash(true)}>Move to Trash</button>}
            </div>
            <div className="studio-save"><DraftBar ref={showBar} key={session.anime+":"+form.id+":"+form.revision} entity="anime" id={form.id} account={email}
              payload={animePayload(form)} original={animePayload(baseline)} baseRevision={form.revision??0} dirty={dirty} onPublishing={setPublishing}
              onRestore={payload=>{
                const draft = restoreAnime(form,payload);
                const entries = anime.filter(a=>a.collectionId===draft.collectionId);
                const sortOrder = draftPosition(entries,draft.sortOrder,draft.id);
                setForm({...draft,sortOrder});
                if (sortOrder !== draft.sortOrder) setNotice({ kind: "success", message: sortOrder < 0
                  ? "The spot in your draft was taken and that shelf is full. Choose another in Placement."
                  : `The spot in your draft was taken, so it now uses spot ${sortOrder + 1}.` });
              }}
              onDiscard={() => { if (existing) setForm(baseline); else leaveShow(); void reloadDrafts(); }}
              show={{ published: baseline.isPublished, place, publicUrl: "/anime/" + baseline.slug, blocker, fixBlocker }}
              onPublished={async(revision, visible=true)=>{
                const next={...form,revision,isPublished:visible};
                setForm(next);setBaseline(next);
                // A new web address would no longer match the one in the browser.
                if (target && target.slug !== form.slug) void navigate("/admin?show=" + form.id, { replace: true, state: location.state });
                await published();
              }} /></div>
          </form>
        </div>
      </div>
      <div id="editor-collections" hidden={tab !== "collections"}>
        <CollectionsPanel key={session.collections} openId={openCollection} anime={anime} collections={collections} account={email} bar={collectionBar}
          onPublishing={setPublishing} onPublished={published} onError={message => setNotice({ kind: "error", message })}/>
      </div>
      <div id="editor-recovery" hidden={tab !== "recovery"}>
        <RecoveryPanel active={tab === "recovery"} account={email} anime={allAnime} collections={allCollections} drafts={drafts}
          refresh={refresh} onDraft={openDraft} onDiscarded={draftDiscarded}/>
      </div>
      <div id="editor-site" hidden={tab !== "site"}>
        <SitePanel key={session.site_settings} home={home} settings={settings} account={email} bar={siteBar} introBar={introBar}
          onPublishing={setPublishing} onPublished={published}/>
      </div>
      <div id="editor-account" hidden={tab !== "account"}>{preview ? <section className="admin-panel max-w-3xl"><h2>Local preview</h2><p>Account changes are disabled. Entries reset when the preview server restarts.</p></section> : <>{tab==="account" && <PasskeySettings />}<PasswordSettings email={email} busy={busy} runAction={runAction} /></>}</div>
    </fieldset>{signOutOpen && <SignOutDialog onCancel={() => setSignOutOpen(false)} onConfirm={() => { setSignOutOpen(false); void runAction("Signing out…", "Signed out.", async () => { const result = await supabase?.auth.signOut(); if (result?.error) throw result.error; }); }} />}
    {confirmTrash && <ConfirmDialog title={`Move ${baseline.title} to Trash?`} onCancel={()=>setConfirmTrash(false)} onConfirm={moveToTrash}>Visitors will no longer see it. You can restore it from Drafts.</ConfirmDialog>}
    </div>
    <SaveToast notice={publishing ? { kind: "saving", message: "Publishing… Keep this page open." } : notice} onDismiss={dismissNotice} />
  </AdminShell>;
}

function AdminShell({ children }: { children: ReactNode }) {
  return <div className="studio"><div className="archive"><SiteNavigation studio /></div><main className="studio-body">{children}</main></div>;
}
