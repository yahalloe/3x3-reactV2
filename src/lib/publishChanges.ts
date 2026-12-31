import type { Entity, Payload } from "./editorDrafts";
import type { Draft, Orders } from "./draftStore";
import { tidy } from "./draftStore.ts";
import { boardPositions, draftPosition, positionIsAvailable } from "./adminModel.ts";

export type Spot = { id: string; collectionId: string; sortOrder: number; revision: number };
export type PublishApi = {
  spots: () => Promise<Spot[]>;
  write: (entity: Entity, id: string, payload: Payload, base: number, revision: number) => Promise<number>;
  publish: (entity: Entity, id: string, revision: number) => Promise<Payload>;
  arrange: (shelf: string, moves: { id: string; revision: number; spot: number }[]) => Promise<void>;
  explain: (error: unknown) => string;
};
export const orderKey = (shelf: string) => "order:" + shelf;

/**
 * Publish several changes, one database transaction each. `layouts` holds the spots of every shelf as the editor
 * shows them, and `arranged` the shelves whose new order goes out too. Returns a message for each change that
 * could not be published. The rest is live.
 */
export async function publishChanges(drafts: Draft[], layouts: Orders, arranged: string[], api: PublishApi) {
  const failed = new Map<string, string>();
  const send = async (draft: Draft, extra: Payload = {}) => {
    const payload = { ...tidy(draft.payload), ...extra };
    const same = Object.keys(extra).every(key => draft.payload[key] === extra[key]);
    try {
      const revision = same ? draft.revision : await api.write(draft.entity, draft.id, payload, draft.base, draft.revision);
      return await api.publish(draft.entity, draft.id, revision);
    } catch (cause) {
      failed.set(draft.key, api.explain(cause));
      return null;
    }
  };

  for (const draft of drafts) if (draft.entity !== "anime") await send(draft);

  const shows = drafts.filter(draft => draft.entity === "anime");
  let waiting = shows, spots: Spot[] = [];
  if (shows.length || arranged.length) {
    try { spots = await api.spots(); }
    catch (cause) {
      const message = api.explain(cause);
      for (const key of [...shows.map(draft => draft.key), ...arranged.map(orderKey)]) failed.set(key, message);
      return failed;
    }
  }
  const shelfOf = (draft: Draft) => String(draft.payload.collection_id);
  const spotFor = (draft: Draft) => {
    const others = spots.filter(spot => spot.collectionId === shelfOf(draft) && spot.id !== draft.id);
    const own = Number(draft.payload.sort_order), current = spots.find(spot => spot.id === draft.id);
    // A new order moves the shows that already live on a shelf, all at once, further down.
    if (current?.collectionId === shelfOf(draft)) return { ready: true, spot: positionIsAvailable(others, own) ? own : current.sortOrder };
    const shown = layouts[shelfOf(draft)]?.indexOf(draft.id) ?? -1, wanted = shown >= 0 ? shown : own;
    return { ready: positionIsAvailable(others, wanted), spot: draftPosition(others, wanted, draft.id) };
  };
  while (waiting.length) {
    // A show whose spot is still taken waits for the one that is leaving it.
    const draft = waiting.find(item => spotFor(item).ready) ?? waiting.find(item => spotFor(item).spot >= 0) ?? waiting[0];
    waiting = waiting.filter(item => item !== draft);
    const sortOrder = spotFor(draft).spot;
    if (sortOrder < 0) { failed.set(draft.key, "That shelf is full. Choose another one."); continue; }
    // A show that was never published is private until now.
    const row = await send(draft, { sort_order: sortOrder, ...(draft.base === 0 && { is_published: true }) });
    if (row) spots = [...spots.filter(spot => spot.id !== draft.id),
      { id: draft.id, collectionId: shelfOf(draft), sortOrder, revision: Number(row.revision) }];
  }
  for (const shelf of arranged) {
    const { slots } = boardPositions(spots.filter(spot => spot.collectionId === shelf), layouts[shelf]);
    const moves = slots.flatMap((spot, index) => spot && spot.sortOrder !== index ? [{ id: spot.id, revision: spot.revision, spot: index }] : []);
    if (!moves.length) continue;
    try { await api.arrange(shelf, moves); }
    catch (cause) { failed.set(orderKey(shelf), api.explain(cause)); }
  }
  return failed;
}
