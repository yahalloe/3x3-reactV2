import type { Entity, Payload, SavedDraft } from "./editorDrafts";
import { samePayload } from "./editorPayloads.ts";

export type Draft = {
  key: string; entity: Entity; id: string; payload: Payload;
  /** Revision of the published version this draft started from. Zero for something new. */
  base: number;
  /** Revision of the copy in the database. Zero until it is saved for the first time. */
  revision: number;
  updated: string;
  state: "waiting" | "saving" | "saved" | "failed";
  error: string;
};
/** The order you want on each shelf, by collection id: nine spots with a show id or nothing. */
export type Orders = Record<string, (string | null)[]>;
export type Drafts = { ready: boolean; error: string; drafts: Draft[]; orders: Orders };

/** The database calls, so that tests can stand in for them. */
export type DraftApi = {
  list: () => Promise<SavedDraft[]>;
  write: (entity: Entity, id: string, payload: Payload, base: number, revision: number) => Promise<number>;
  remove: (entity: Entity, id: string, revision: number) => Promise<void>;
  explain: (error: unknown) => string;
};
type LocalCopy = { payload: Payload; base_revision: number; revision: number; unsaved?: boolean };

export const draftKey = (entity: Entity, id: string) => entity + ":" + id;
const now = () => new Date().toISOString();

/**
 * Every private draft in one place. Edits show at once, reach the database a second later, and are kept in
 * this browser until they do. Public pages never read any of it.
 */
export class DraftStore {
  /** A draft without a payload is on its way out. `undone` is the text that made it unnecessary. */
  private drafts = new Map<string, Omit<Draft, "payload"> & { payload: Payload | null; undone?: Payload }>();
  /** The text the database has, to notice edits made while a save was under way. */
  private stored = new Map<string, Payload | null>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private running = new Map<string, Promise<boolean>>();
  private listeners = new Set<() => void>();
  private saves = 0;
  private view: Drafts = { ready: false, error: "", drafts: [], orders: {} };
  private api: DraftApi;
  private prefix: string;
  private ordersKey: string;
  private delay: number;

  constructor(account: string, api: DraftApi, delay = 1000) {
    this.api = api;
    this.delay = delay;
    this.prefix = `archive:editor-draft:v1:${account}:`;
    this.ordersKey = `archive:editor-order:v1:${account}`;
    this.view.orders = this.read<Orders>(this.ordersKey) ?? {};
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  snapshot = () => this.view;
  private show(patch: Partial<Drafts> = {}) {
    this.view = { ...this.view, ...patch, drafts: [...this.drafts.values()].filter((draft): draft is Draft => draft.payload !== null) };
    this.listeners.forEach(listener => listener());
  }

  /** Read the drafts from the database. Text that has not been saved yet is kept. */
  async load({ quiet = false, mine = false } = {}) {
    let saved: SavedDraft[], saves: number;
    try {
      // A save that finishes meanwhile makes the answer out of date.
      do { saves = this.saves; saved = await this.api.list(); } while (saves !== this.saves);
    } catch (cause) {
      if (!quiet) this.show({ error: this.api.explain(cause) });
      return false;
    }
    const waiting = new Set([...this.drafts.values()].filter(draft => draft.payload !== this.stored.get(draft.key)).map(draft => draft.key));
    for (const key of this.drafts.keys()) if (!waiting.has(key)) { this.drafts.delete(key); this.stored.delete(key); }
    // The database only accepts text written on top of the newest draft it has.
    if (mine) for (const key of waiting) {
      const newest = saved.find(row => draftKey(row.entity, row.entity_id) === key)?.revision ?? 0;
      this.drafts.set(key, { ...this.drafts.get(key)!, revision: newest });
    }
    for (const row of saved) {
      const key = draftKey(row.entity, row.entity_id);
      if (waiting.has(key)) continue;
      this.drafts.set(key, { key, entity: row.entity, id: row.entity_id, payload: row.payload, base: row.base_revision,
        revision: row.revision, updated: row.updated_at, state: "saved", error: "" });
      this.stored.set(key, row.payload);
    }
    if (!this.view.ready) this.recover();
    this.show({ ready: true, error: "" });
    return true;
  }
  /** Save again after something went wrong. The text on screen wins, also over a draft from another device. */
  async retry() { return await this.load({ mine: true }) && this.flushAll(); }
  /** Bring back text typed just before the page closed, unless a newer draft has replaced it since. */
  private recover() {
    let names: string[] = [];
    try { names = Object.keys(localStorage).filter(name => name.startsWith(this.prefix)); } catch { /* Optional. */ }
    for (const name of names) {
      const [, entity, id] = /^([a-z_]+):(.+)$/.exec(name.slice(this.prefix.length)) ?? [];
      const copy = this.read<LocalCopy>(name);
      const cloud = this.drafts.get(entity + ":" + id);
      const unsaved = !!copy?.payload && Number.isInteger(copy.base_revision) && (copy.unsaved || copy.revision === 0)
        && (!cloud || (copy.revision >= cloud.revision && copy.base_revision === cloud.base));
      if (!unsaved) { this.write(name, null); continue; }
      const key = draftKey(entity as Entity, id);
      this.drafts.set(key, { key, entity: entity as Entity, id, payload: copy.payload, base: copy.base_revision,
        revision: cloud?.revision ?? 0, updated: now(), state: "waiting", error: "" });
      this.schedule(key);
    }
  }

  /** Replace a draft. Text that matches the published version leaves nothing to publish, so the draft goes. */
  edit(entity: Entity, id: string, payload: Payload, published?: { payload: Payload; revision: number }) {
    const key = draftKey(entity, id);
    const current = this.drafts.get(key);
    const undone = !!published && samePayload(tidy(payload), tidy(published.payload)) && (current?.base ?? published.revision) === published.revision;
    if (undone && !current) return;
    this.drafts.set(key, {
      key, entity, id, payload: undone ? null : payload, undone: undone ? payload : undefined, base: current?.base ?? published?.revision ?? 0,
      revision: current?.revision ?? 0, updated: now(), state: "waiting", error: "",
    });
    this.keep(key);
    this.show();
    this.schedule(key);
  }
  /** Delete a draft for good. The published version is untouched. */
  discard(key: string) {
    const current = this.drafts.get(key);
    if (!current) return Promise.resolve(true);
    this.drafts.set(key, { ...current, payload: null, undone: undefined, state: "waiting", error: "" });
    this.keep(key);
    this.show();
    return this.flush(key);
  }
  /** Keep a draft although the published version has changed since it was started. */
  rebase(key: string, base: number) {
    const current = this.drafts.get(key);
    if (!current?.payload) return;
    this.drafts.set(key, { ...current, payload: { ...current.payload }, base, state: "waiting", error: "" });
    this.keep(key);
    this.show();
    this.schedule(key);
  }
  /** Save the order of a shelf in this browser, or forget it. Visitors see it once it is published. */
  arrange(shelf: string, order?: (string | null)[]) {
    const orders = { ...this.view.orders };
    if (order) orders[shelf] = order; else delete orders[shelf];
    this.write(this.ordersKey, Object.keys(orders).length ? orders : null);
    this.show({ orders });
  }

  private schedule(key: string) {
    clearTimeout(this.timers.get(key));
    this.timers.set(key, setTimeout(() => void this.flush(key), this.delay));
  }
  /** Save one draft now. Requests for the same draft wait for each other and always send the newest text. */
  async flush(key: string): Promise<boolean> {
    clearTimeout(this.timers.get(key));
    while (this.running.has(key)) await this.running.get(key);
    const draft = this.drafts.get(key);
    if (!draft || draft.payload === this.stored.get(key)) return true;
    const run = this.send(key);
    this.running.set(key, run);
    try { return await run; } finally { this.running.delete(key); }
  }
  /** Save everything now. False when something could not be saved. */
  async flushAll() {
    return (await Promise.all([...this.drafts.keys()].map(key => this.flush(key)))).every(Boolean);
  }
  private async send(key: string) {
    const { entity, id, payload, base, revision } = this.drafts.get(key)!;
    this.patch(key, { state: "saving", error: "" });
    try {
      if (payload) {
        const next = await this.api.write(entity, id, tidy(payload), base, revision);
        this.stored.set(key, payload);
        this.patch(key, { revision: next, ...(this.drafts.get(key)?.payload === payload && { state: "saved" }) });
      } else {
        if (revision) await this.api.remove(entity, id, revision);
        this.stored.delete(key);
        if (this.drafts.get(key)?.payload === null) this.drafts.delete(key);
        else this.patch(key, { revision: 0 });
        this.show();
      }
      this.saves++;
      // The copy in this browser is only for text that the database does not have.
      this.keep(key);
      return true;
    } catch (cause) {
      const current = this.drafts.get(key), error = this.api.explain(cause);
      // A draft that could not be deleted is still there, so it shows again.
      if (payload || current?.payload) this.patch(key, { state: "failed", error });
      else if (current?.undone) this.patch(key, { payload: current.undone, state: "failed", error });
      else this.patch(key, { payload: this.stored.get(key) ?? null, state: "saved" });
      return false;
    }
  }
  private patch(key: string, patch: Partial<Omit<Draft, "payload">> & { payload?: Payload | null }) {
    const current = this.drafts.get(key);
    if (!current) return;
    this.drafts.set(key, { ...current, ...patch });
    this.show();
  }

  /** True while closing the page would lose something. */
  get unsaved() { return [...this.drafts.values()].some(draft => draft.payload !== this.stored.get(draft.key)); }

  private keep(key: string) {
    const draft = this.drafts.get(key);
    this.write(this.prefix + key, draft?.payload && draft.payload !== this.stored.get(key)
      ? { payload: draft.payload, base_revision: draft.base, revision: draft.revision, unsaved: true } satisfies LocalCopy : null);
  }
  private read<T>(name: string): T | null {
    try { return JSON.parse(localStorage.getItem(name) ?? "null") as T | null; } catch { return null; }
  }
  private write(name: string, value: unknown) {
    try {
      if (value) localStorage.setItem(name, JSON.stringify(value));
      else localStorage.removeItem(name);
    } catch { /* The copy in this browser is optional. */ }
  }
}

/** Spaces at the end of a title are fine while typing, and gone once it is saved. */
export function tidy(payload: Payload): Payload {
  return typeof payload.title === "string" ? { ...payload, title: payload.title.trim() } : payload;
}
