import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { type Collection, type SiteSettings, useContent } from "../../content/ContentProvider";
import { firstFreePosition, moveToSpot } from "../../lib/adminModel";
import { boardTitle, label } from "../../lib/archiveLabels";
import { DraftStore, type Draft } from "../../lib/draftStore";
import { arrangeShelf, currentSpots, deleteDraft, errorMessage, listDrafts, publishDraft, writeDraft, type Entity } from "../../lib/editorDrafts";
import { animePayload, settingsPayload, type AnimeForm } from "../../lib/editorPayloads";
import { hapticTick } from "../../lib/haptics";
import { animeImportFields, knownMalId } from "../../lib/jikan";
import { publishChanges } from "../../lib/publishChanges";
import { blankAnime, editedSettings, editedShelves, editedShows, isHome, listChanges, settingsId, shelfLayout, shelfPayload, shelfProblem,
  showProblem, spotIds, type Change, type Layout, type Shelf, type Show, type SiteText } from "../../lib/studioModel";
import { supabase } from "../../lib/supabase";
import { useTheme } from "../../lib/useTheme";
import { Board } from "./Board";
import { CollectionsPanel } from "./CollectionsPanel";
import { ConfirmDialog } from "./ConfirmDialog";
import { DraftNote } from "./DraftNote";
import { InlineText, Toast, type Notice } from "./EditorControls";
import { AddDialog, FindDialog } from "./FindDialog";
import { PasskeySettings } from "./PasskeySettings";
import { PasswordSettings } from "./PasswordSettings";
import { useRebuild } from "./PublicationStatus";
import { PublishDialog, PublishPill, type Phase } from "./PublishPill";
import { RecoveryPanel } from "./RecoveryPanel";
import { ShowPanel } from "./ShowPanel";
import { SitePanel } from "./SitePanel";
import { TopBar } from "./TopBar";

const preview = import.meta.env.DEV && import.meta.env.MODE === "studio";
const sections = ["recovery", "site", "collections", "account"] as const;
const api = { spots: currentSpots, write: writeDraft, publish: publishDraft, arrange: arrangeShelf, explain: errorMessage };
const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((item, index) => item === b[index]);
/** Shows whose collection is in Trash still need a place where they can be opened. */
const orphanShelf = "other";

/**
 * Studio after sign-in: your 3×3 as visitors see it, with your drafts already in place. The address decides what is
 * open, so Back, refresh and bookmarks work. ?shelf= picks a board, ?show= opens a show by slug or draft id, and
 * ?tab= opens another section.
 */
export function Workspace({ email }: { email: string }) {
  const { anime: allAnime, collections: allCollections, settings, refresh, error: contentError } = useContent();
  const [store] = useState(() => new DraftStore(email, { list: listDrafts, write: writeDraft, remove: deleteDraft, explain: errorMessage }));
  const { ready, error: draftError, drafts: allDrafts, orders } = useSyncExternalStore(store.subscribe, store.snapshot);
  // Signing in reveals hidden shows, so wait for them before following a link to one.
  const [refreshed, setRefreshed] = useState(false);
  // The built-in catalog has no revisions. It shows until the database answers.
  const loaded = ready && refreshed && allCollections.some(item => item.revision !== undefined);

  const { shows, shelves, site, layouts, changes, drafts } = useMemo(() => {
    const anime = allAnime.filter(item => !item.deletedAt), collections = allCollections.filter(item => !item.deletedAt);
    // A draft of something in Trash comes back when it is restored.
    const trashed = new Set([...allAnime, ...allCollections].filter(item => item.deletedAt).map(item => item.id));
    const drafts = allDrafts.filter(draft => !trashed.has(draft.id));
    const shows = editedShows(anime, drafts), shelves = editedShelves(collections, drafts), site = editedSettings(settings, drafts);
    const layouts: Record<string, Layout> = Object.fromEntries(shelves.map(shelf => [shelf.id, shelfLayout(shows, shelf.id, orders[shelf.id])]));
    return { shows, shelves, site, layouts, drafts, changes: listChanges(shows, shelves, site, layouts, orders) };
  }, [allAnime, allCollections, settings, allDrafts, orders]);
  const boards = shelves.filter(shelf => shelf.published);
  const orphans = shows.filter(show => !boards.some(shelf => shelf.id === show.form.collectionId));

  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const section = sections.find(name => name === params.get("tab"));
  const showKey = section ? null : params.get("show");
  const lastOpen = useRef<{ key: string | null; id?: string; shelf?: string }>({ key: null });
  const found = showKey === null ? undefined : shows.find(show => show.published?.slug === showKey) ?? shows.find(show => show.id === showKey)
    // Publishing a new web address leaves the old one in the browser for a moment.
    ?? (lastOpen.current.key === showKey ? shows.find(show => show.id === lastOpen.current.id) : undefined);
  const open = loaded ? found : undefined;
  const showing = showKey !== null;
  // A deleted draft leaves you on the shelf it was on.
  const shelfId = found?.form.collectionId ?? (showing && lastOpen.current.key === showKey ? lastOpen.current.shelf : undefined);
  const board: Shelf | undefined = boards.find(shelf => shelfId ? shelf.id === shelfId : shelf.form.slug === params.get("shelf"))
    ?? (orphans.length && (found || params.get("shelf") === orphanShelf) ? undefined : boards.find(shelf => isHome(shelf.published!)) ?? boards[0]);
  const layout: Layout = board ? layouts[board.id] : { slots: Array.from({ length: 9 }, (_, index) => orphans[index]), overflow: orphans.slice(9) };
  const boardPath = (id = board?.id) => {
    const shelf = boards.find(item => item.id === id);
    return !shelf ? "/admin?shelf=" + orphanShelf : isHome(shelf.published!) ? "/admin" : "/admin?shelf=" + encodeURIComponent(shelf.published!.slug);
  };
  const keyOf = (show: Show) => show.published?.slug ?? show.id;

  const [way, setWay] = useState(0);
  const [byHand, setByHand] = useState<string>();
  const [finding, setFinding] = useState(false);
  const [adding, setAdding] = useState<{ shelf: Shelf; spot: number } | null>(null);
  const [openCollection, setOpenCollection] = useState<string>();
  const [reviewing, setReviewing] = useState(false);
  const [errors, setErrors] = useState(new Map<string, string>());
  const [phase, setPhase] = useState<Phase>("");
  const [confirm, setConfirm] = useState<{ title: string; body: string; label: string; run: () => void } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const dismiss = useCallback(() => setNotice(null), []);
  const { rebuild, message: rebuildProblem, dismiss: dismissRebuild } = useRebuild();
  const [dark, toggleTheme] = useTheme();

  useEffect(() => { void refresh().then(() => setRefreshed(true)); void store.load(); }, [refresh, store]);
  // Coming back to this tab picks up drafts from your phone or another tab.
  useEffect(() => {
    const sync = () => { if (document.visibilityState === "visible" && store.snapshot().ready) void store.load({ quiet: true }); };
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [store]);
  // Leaving Studio saves what was typed a moment ago.
  useEffect(() => () => { void store.flushAll(); }, [store]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!store.unsaved && phase !== "busy") return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [store, phase]);
  useEffect(() => {
    if (phase !== "done") return;
    const timer = setTimeout(() => setPhase(""), 2600);
    return () => clearTimeout(timer);
  }, [phase]);
  // An order that is live, or that you dragged back, is no longer a change.
  useEffect(() => {
    if (!loaded || phase === "busy") return;
    for (const id of Object.keys(orders)) {
      if (!layouts[id] || same(spotIds(layouts[id]), spotIds(shelfLayout(shows, id)))) store.arrange(id);
    }
  }, [loaded, phase, orders, layouts, shows, store]);

  /* Opening and closing shows */
  const openId = open?.id, boardAddress = boardPath();
  useEffect(() => {
    if (!loaded || showKey === null) return;
    if (!open) void navigate(boardAddress, { replace: true });
    else {
      lastOpen.current = { key: showKey, id: open.id, shelf: open.form.collectionId };
      const key = open.published?.slug ?? open.id;
      if (key !== showKey && open.id !== showKey) void navigate("/admin?show=" + encodeURIComponent(key), { replace: true, state: location.state });
    }
  }, [loaded, open, showKey, navigate, location.state, boardAddress]);
  // The panel keeps its show while it slides away.
  const [panel, setPanel] = useState({ open: showing, leaving: false });
  if (panel.open !== showing) setPanel({ open: showing, leaving: !showing });
  const lastShow = useRef<Show>(undefined);
  useEffect(() => { if (open) lastShow.current = open; });
  useEffect(() => {
    if (!panel.leaving) return;
    const id = lastShow.current?.id;
    if (id && !document.activeElement?.closest(".top-bar, dialog")) document.querySelector<HTMLElement>(`.tile[data-show-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    const timer = setTimeout(() => setPanel(current => ({ ...current, leaving: false })), 520);
    return () => clearTimeout(timer);
  }, [panel.leaving]);
  // A show that was opened by hand and left empty is not worth keeping.
  const latest = useRef(shows);
  useEffect(() => { latest.current = shows; });
  useEffect(() => () => {
    const left = latest.current.find(show => show.id === openId);
    if (left?.draft && !left.published && !left.form.title.trim() && !left.form.cardImageUrl && !left.form.editorNote.trim()) void store.discard(left.draft.key);
  }, [openId, store]);
  useLayoutEffect(() => {
    if (openId) document.querySelector(`.tile[data-show-id="${CSS.escape(openId)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [openId]);
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [section, board?.id]);
  useEffect(() => { document.title = (open?.form.title ? open.form.title + " · " : "") + "Studio · Yahallo"; });

  const openShow = (show: Show, direction = 0) => {
    hapticTick();
    setWay(direction);
    const path = "/admin?show=" + encodeURIComponent(keyOf(show));
    // Flipping through shows is one step back to the board, not nine.
    if (showing) void navigate(path, { replace: true, state: location.state });
    else void navigate(path, { state: { board: section ? undefined : boardPath() } });
  };
  const closeShow = () => {
    hapticTick();
    if (location.state?.board === boardPath()) void navigate(-1);
    else void navigate(boardPath(), { replace: true });
  };
  const flip = (direction: 1 | -1) => {
    const row = [...layout.slots, ...layout.overflow].filter(show => show !== undefined);
    const at = row.findIndex(show => show.id === openId);
    if (row.length > 1) openShow(row[(at + direction + row.length) % row.length], direction);
  };

  /* Editing */
  const changeShow = (show: Show, patch: Partial<AnimeForm>) => store.edit("anime", show.id, animePayload({ ...show.form, ...patch }),
    show.published && { payload: animePayload(show.published), revision: show.published.revision ?? 1 });
  const changeShelf = (shelf: Shelf, patch: Partial<Collection>) => {
    const home = !!shelf.published && isHome(shelf.published);
    store.edit("collections", shelf.id, shelfPayload({ ...shelf.form, ...patch }, home),
      shelf.published && { payload: shelfPayload(shelf.published, home), revision: shelf.published.revision ?? 1 });
  };
  const changeSite = (patch: Partial<SiteSettings>) => store.edit("site_settings", settingsId, settingsPayload({ ...site.form, ...patch }),
    { payload: settingsPayload(settings), revision: settings.revision ?? 1 });
  const changeHeading = (text: string) => {
    if (!board?.published) return;
    const home = isHome(board.published);
    // Typing the old heading again brings back the exact text behind it.
    const undone = text === boardTitle(board.published, settings.homeTitle);
    if (home) changeSite({ homeTitle: undone ? settings.homeTitle : text.trim() && text.trimEnd() + " 3×3" });
    else changeShelf(board, { title: undone ? board.published.title : text });
  };
  const moveToShelf = (show: Show, id: string) => {
    const { slots } = layouts[id], spot = show.published?.collectionId === id ? show.published.sortOrder : -1;
    changeShow(show, { collectionId: id, sortOrder: spot >= 0 && !slots[spot] ? spot : slots.findIndex(item => !item) });
  };
  const moveTile = (from: number, to: number) => {
    if (!board) return;
    const next = moveToSpot(spotIds(layout), from, to);
    store.arrange(board.id, same(next, spotIds(shelfLayout(shows, board.id))) ? undefined : next);
  };
  const keep = (item: Show | Shelf | SiteText) => {
    if (item.draft) store.rebase(item.draft.key, item.published?.revision ?? (item === site ? 1 : 0));
  };
  const askDiscard = (draft: Draft | undefined, title: string, published: boolean) => {
    if (!draft) return;
    setConfirm({
      title: published ? "Discard your changes?" : `Delete the draft of ${title || "this show"}?`, label: published ? "Discard" : "Delete",
      body: published ? "The published version stays as it is." : "It was never published, so nothing else keeps it.",
      run: () => void store.discard(draft.key).then(done => {
        if (done) return;
        setNotice({ kind: "error", message: "The draft could not be discarded. Try again." });
        void store.load({ quiet: true });
      }),
    });
  };

  /* Adding */
  const startAdding = (shelf?: Shelf, spot = shelf ? layouts[shelf.id].slots.findIndex(item => !item) : -1) => {
    const target = shelf && spot >= 0 ? shelf : boards.find(item => layouts[item.id].slots.some(slot => !slot));
    setFinding(false);
    if (!target) setNotice({ kind: "error", message: "Every shelf is full. Move a show to Trash, or make a new collection first." });
    else setAdding({ shelf: target, spot: target === shelf ? spot : layouts[target.id].slots.findIndex(item => !item) });
  };
  const addShow = (fields: Partial<AnimeForm>) => {
    if (!adding) return;
    setAdding(null);
    // Shows from before the catalog import have a web address of their own.
    const known = fields.slug && knownMalId(fields.slug);
    const existing = fields.slug && shows.find(({ form, published }) => form.slug === fields.slug || published?.slug === fields.slug || (known && knownMalId(form.slug) === known));
    if (existing) {
      const shelf = shelves.find(item => item.id === existing.form.collectionId);
      setNotice({ kind: "success", message: `${existing.form.title} is already ${shelf ? "on " + label(shelf.form) : "in your shows"}.` });
      openShow(existing);
      return;
    }
    if (fields.slug && allAnime.some(item => item.deletedAt && item.slug === fields.slug)) {
      setNotice({ kind: "error", message: `${fields.title} is in Trash. Restore it from Drafts instead.`, action: { label: "Open Drafts", run: () => { setNotice(null); void navigate("/admin?tab=recovery"); } } });
      return;
    }
    const id = crypto.randomUUID();
    store.edit("anime", id, animePayload({ ...blankAnime(id), collectionId: adding.shelf.id, sortOrder: adding.spot, ...fields }));
    setByHand(fields.title ? undefined : id);
    setWay(0);
    const state = { board: section ? undefined : boardPath(adding.shelf.id) };
    void navigate("/admin?show=" + id, showing ? { replace: true, state: location.state } : { state });
  };
  const newCollection = () => {
    const id = crypto.randomUUID();
    const others = shelves.filter(shelf => !(shelf.published && isHome(shelf.published))).map(shelf => shelf.form);
    store.edit("collections", id, shelfPayload({ id, slug: "", title: "", eyebrow: "Genre collection", description: "", coverImageUrl: "",
      sortOrder: firstFreePosition(others), isPublished: false }, false));
    setOpenCollection(id);
  };

  /* Publishing and other actions that visitors notice */
  const announce = async () => {
    void rebuild();
    await Promise.all([refresh(), store.load()]);
    try { localStorage.setItem("archive:published:changed", String(Date.now())); } catch { /* Optional cross-tab signal */ }
  };
  const publish = async (keys: string[]) => {
    hapticTick();
    setReviewing(false);
    setErrors(new Map());
    setPhase("busy");
    const picked = new Set(keys);
    const arranged = changes.filter(change => change.kind === "order" && picked.has(change.key)).map(change => change.id);
    try {
      if (!(await store.flushAll())) throw new Error("Your last changes aren’t saved yet, so nothing was published. Retry the save first.");
      const wanted = Object.fromEntries(Object.entries(layouts).map(([id, item]) => [id, spotIds(item)]));
      const failed = await publishChanges(store.snapshot().drafts.filter(draft => picked.has(draft.key)), wanted, arranged, api);
      if (failed.size < picked.size) await announce();
      else await store.load();
      setPhase(failed.size ? "" : "done");
      if (failed.size) { setErrors(failed); setReviewing(true); }
    } catch (cause) {
      setPhase("");
      setNotice({ kind: "error", message: errorMessage(cause) });
    }
  };
  const runAction = async (saving: string, success: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setNotice({ kind: "saving", message: saving });
    try { await action(); setNotice(success ? { kind: "success", message: success } : null); }
    catch (cause) { setNotice({ kind: "error", message: errorMessage(cause) }); }
    finally { setBusy(false); }
  };
  const askTrash = (show: Show) => setConfirm({
    title: `Move ${show.published?.title} to Trash?`, label: "Move to Trash", body: "Visitors stop seeing it right away. You can restore it from Drafts.",
    run: () => void runAction("Moving to Trash…", "Moved to Trash. You can restore it from Drafts.", async () => {
      if (!supabase) throw new Error("The content service is not configured.");
      const result = await supabase.from("anime").update({ deleted_at: new Date().toISOString(), is_published: false })
        .eq("id", show.id).eq("revision", show.published?.revision ?? 1).select("id").single();
      if (result.error) throw result.error;
      void navigate(boardPath(), { replace: true });
      await announce();
    }),
  });
  const askSignOut = () => setConfirm({
    title: "Sign out of Studio?", label: "Sign out", body: "Your drafts are saved and will be here when you come back.",
    run: () => void runAction("Signing out…", "", async () => {
      if (!(await store.flushAll())) throw new Error("Your last changes aren’t saved yet. Retry the save before signing out.");
      const result = await supabase?.auth.signOut();
      if (result?.error) throw result.error;
    }),
  });
  const openRecord = (entity: Entity, id: string) => {
    const show = entity === "anime" && shows.find(item => item.id === id);
    if (entity === "anime") void navigate("/admin?show=" + encodeURIComponent(show ? keyOf(show) : id));
    else if (entity === "site_settings" || shelves.some(shelf => shelf.id === id && shelf.published && isHome(shelf.published))) void navigate("/admin?tab=site");
    else { setOpenCollection(id); void navigate("/admin?tab=collections"); }
  };
  const fix = (change: Change) => {
    setReviewing(false);
    openRecord(change.kind === "show" ? "anime" : change.kind === "site" ? "site_settings" : "collections", change.id);
  };
  const retry = () => { void refresh(); void (ready ? store.retry() : store.load()); };

  /* Keyboard */
  const keys = useRef({ closeShow, flip, showing });
  useEffect(() => { keys.current = { closeShow, flip, showing }; });
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const command = (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
      if (command && event.key.toLowerCase() === "s") { event.preventDefault(); void store.flushAll(); return; }
      if (document.querySelector("dialog[open], :popover-open")) return;
      if (command && event.key.toLowerCase() === "k") { event.preventDefault(); setFinding(true); return; }
      if (event.defaultPrevented || !keys.current.showing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const typing = (event.target as Element).closest?.<HTMLElement>("input, textarea");
      if (event.key === "Escape") { if (typing) typing.blur(); else keys.current.closeShow(); }
      if (!typing && (event.key === "ArrowLeft" || event.key === "ArrowRight")) { event.preventDefault(); keys.current.flip(event.key === "ArrowLeft" ? -1 : 1); }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [store]);

  const tabs = boards.map(shelf => ({ id: shelf.id, name: label(shelf.form) || "Untitled", hidden: !shelf.form.isPublished }));
  if (orphans.length) tabs.push({ id: orphanShelf, name: "Other shows", hidden: true });
  const shown = open ?? (panel.leaving ? lastShow.current : undefined);
  const heading = board ? boardTitle(board.form, site.form.homeTitle) : "Other shows";
  const attention = [board, board && isHome(board.published!) ? site : undefined].filter(item => item?.draft && (item.stale || item.draft.state === "failed"));
  const failing = drafts.some(draft => draft.state === "failed");
  const unanswered = !loaded && (draftError || (refreshed && contentError));

  return <div className="workspace" data-open={showing || undefined}>
    <main className="stage" inert={phase === "busy" || undefined}>
      <TopBar shelves={tabs} current={section ? undefined : board?.id ?? orphanShelf} badge={preview ? "Local preview" : undefined}
        onShelf={id => { if (showing) void navigate(boardPath(id), { replace: true }); else void navigate(boardPath(id)); }}
        onFind={() => setFinding(true)} menu={[
          { label: "Drafts", note: drafts.length || undefined, current: section === "recovery", run: () => void navigate("/admin?tab=recovery") },
          { label: "Site text", current: section === "site", run: () => void navigate("/admin?tab=site") },
          { label: "Collections", current: section === "collections", run: () => void navigate("/admin?tab=collections") },
          { label: "Account", current: section === "account", run: () => void navigate("/admin?tab=account") },
          null,
          { label: "Add a show", run: () => startAdding(board) },
          { label: dark ? "Light theme" : "Dark theme", run: toggleTheme },
          { label: "View your site", run: () => void navigate("/") },
          ...(preview ? [] : [{ label: "Sign out", run: askSignOut }]),
        ]} />
      {(unanswered || (loaded && contentError)) && <div className="panel-note" role="alert">
        <p>{loaded ? "Your site’s content could not be refreshed: " : "Your drafts could not be opened: "}{draftError || contentError}</p>
        <button type="button" className="editor-text-button" onClick={() => { void refresh(); void store.load(); }}>Try again</button></div>}

      {!section && <>
        <div className="board-head">
          <h1>{board ? <><InlineText label="Shelf title" name="shelf-title" value={heading} readOnly={!loaded} onChange={changeHeading} /> <span>3×3</span></> : heading}</h1>
          {board ? <InlineText lines label="Shelf introduction" name="shelf-intro" className="board-intro" placeholder="Write a short introduction" value={board.form.description}
            readOnly={!loaded} onChange={description => changeShelf(board, { description })} />
            : <p className="board-intro">The collection of these shows is in Trash. Open one to move it to another shelf.</p>}
        </div>
        {attention.map(item => item && <DraftNote key={item.id} item={item} name={item === site ? "the site text" : "this shelf"} onRetry={retry}
          onKeep={() => keep(item)} onDiscard={() => askDiscard(item.draft, "", true)} />)}
        <Board key={board?.published?.slug ?? orphanShelf} name={heading} layout={layout} openId={showing ? found?.id : undefined} ready={loaded} movable={!!board} live={phase === "done"}
          onOpen={show => show.id === openId ? closeShow() : openShow(show, !openId ? 0 : layout.slots.indexOf(show) < layout.slots.findIndex(item => item?.id === openId) ? -1 : 1)}
          onAdd={spot => startAdding(board, spot)} onMove={moveTile} />
      </>}
      {section && !loaded && !unanswered && <p role="status" className="page-lead">Opening…</p>}
      {loaded && section === "recovery" && <RecoveryPanel anime={allAnime} collections={allCollections} drafts={drafts} refresh={refresh} onOpen={openRecord}
        onRestored={async (entity, id) => { await store.load(); openRecord(entity, id); }} onDiscard={key => store.discard(key)} />}
      {loaded && section === "site" && <SitePanel site={site} home={shelves.find(shelf => shelf.published && isHome(shelf.published))} onChange={changeSite}
        onIntro={description => changeShelf(shelves.find(shelf => shelf.published && isHome(shelf.published))!, { description })}
        onRetry={retry} onKeep={keep} onDiscard={item => askDiscard(item.draft, "", true)} />}
      {loaded && section === "collections" && <CollectionsPanel shelves={shelves} shows={shows} openId={openCollection}
        problem={shelves.map(shelf => shelf.id === openCollection ? shelfProblem(shelf, shelves) : undefined).find(Boolean)}
        onOpen={id => { hapticTick(); setOpenCollection(id); }} onNew={newCollection} onChange={changeShelf} onRetry={retry} onKeep={keep}
        onDiscard={shelf => askDiscard(shelf.draft, shelf.form.title || "this collection", !!shelf.published)} />}
      {section === "account" && <section className="page" aria-labelledby="account-heading"><h1 id="account-heading">Account</h1>
        {preview ? <div className="card"><h2>Local preview</h2><p>Account changes are turned off. Everything resets when the preview server restarts.</p></div>
          : <><PasskeySettings /><PasswordSettings email={email} busy={busy} runAction={runAction} /></>}</section>}

      <PublishPill phase={phase} count={changes.length} failed={failing || (ready && !!draftError)} preview={preview} onPublish={() => { hapticTick(); setErrors(new Map()); setReviewing(true); }} onRetry={retry} />
    </main>
    <aside className="sheet" inert={!showing || phase === "busy"}><div>
      {(showing || panel.leaving) && <ShowPanel show={shown} way={way} shelves={boards} problem={shown && showProblem(shown, shelves, layouts)}
        free={Object.fromEntries(boards.map(shelf => [shelf.id, layouts[shelf.id].slots.filter(slot => !slot).length]))} focusTitle={!!byHand && shown?.id === byHand}
        onChange={patch => { if (shown) changeShow(shown, patch); }} onShelf={id => { if (shown) moveToShelf(shown, id); }} onGo={flip} onClose={closeShow} onRetry={retry}
        onKeepDraft={() => { if (shown) keep(shown); }} onDiscard={() => askDiscard(shown?.draft, shown?.form.title ?? "", !!shown?.published)} onTrash={() => { if (shown) askTrash(shown); }} />}
    </div></aside>

    {finding && <FindDialog shows={shows} shelfName={show => { const shelf = boards.find(item => item.id === show.form.collectionId); return shelf ? label(shelf.form) : "Other shows"; }}
      onPick={show => { setFinding(false); if (show.id !== openId) openShow(show); }} onAdd={loaded ? () => startAdding(board) : undefined} onClose={() => setFinding(false)} />}
    {adding && <AddDialog place={`${label(adding.shelf.form)}, spot ${adding.spot + 1}`} onPick={entry => addShow({ ...animeImportFields(entry), artworkLocked: false })}
      onByHand={() => addShow({})} onClose={() => setAdding(null)} />}
    {reviewing && <PublishDialog changes={changes} errors={errors} onCancel={() => setReviewing(false)} onPublish={keys => void publish(keys)}
      onUndo={change => { hapticTick(); store.arrange(change.id); }} onFix={fix} />}
    {confirm && <ConfirmDialog title={confirm.title} confirm={confirm.label} onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); confirm.run(); }}>{confirm.body}</ConfirmDialog>}
    <Toast notice={notice ?? (rebuildProblem ? { kind: "error", message: rebuildProblem, action: { label: "Retry update", run: () => void rebuild() } } : null)}
      onDismiss={notice ? dismiss : dismissRebuild} />
  </div>;
}
