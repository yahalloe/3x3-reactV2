import { supabase } from './supabase';
export type Entity = 'anime' | 'collections' | 'site_settings';
export type Payload = Record<string, unknown>;
export interface Draft { payload: Payload; base_revision: number; revision: number }
export interface SavedDraft extends Draft { entity: Entity; entity_id: string; updated_at: string }
export function errorMessage(error: unknown) {
  const message = error && typeof error === 'object' && 'message' in error
    ? String(error.message) : 'Unable to save. Your draft has been kept.';
  if (message.includes('active_slot_unique')) return 'That spot was taken in another tab. Refresh and choose another spot.';
  if (message.includes('anime_slug_key')) return 'That web address is already in use. Choose another in the show’s settings.';
  if (message.includes('editor_drafts_pkey') || message.includes('Draft changed in another tab')) return 'This draft was also edited in another tab or on another device. Retry to keep what you see here.';
  // PostgREST reports a function that the database does not have yet.
  if (message.includes('arrange_shelf') && error && typeof error === 'object' && 'code' in error && error.code === 'PGRST202') {
    return 'Rearranging needs a one-time database update. The steps are in docs/editor.md under “Rearrange a shelf”.';
  }
  return message;
}
function client() {
  if (!supabase) throw new Error('Content service unavailable');
  return supabase;
}
export async function loadDraft(entity: Entity, id: string): Promise<Draft | null> {
  const { data, error } = await client().from('editor_drafts').select('payload,base_revision,revision').eq('entity', entity).eq('entity_id', id).maybeSingle();
  if (error) throw error;
  return data;
}
export async function listDrafts(): Promise<SavedDraft[]> {
  const { data, error } = await client().from('editor_drafts').select('entity,entity_id,payload,base_revision,revision,updated_at').order('updated_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
export async function writeDraft(entity: Entity, id: string, payload: Payload, base: number, revision: number) {
  const { data, error } = await client().rpc('save_editor_draft', {p_entity:entity,p_entity_id:id,p_payload:payload,p_base_revision:base,p_expected_revision:revision});
  if (error) throw error;
  return Number(data);
}
/** Delete a saved draft, unless another tab has saved a newer one. The published version is untouched. */
export async function deleteDraft(entity: Entity, id: string, revision: number) {
  const { data, error } = await client().from('editor_drafts').delete().eq('entity', entity).eq('entity_id', id).eq('revision', revision).select('revision');
  if (error) throw error;
  if (revision > 0 && !data?.length) throw new Error('Draft changed in another tab.');
}
export async function publishDraft(entity: Entity, id: string, revision: number) {
  const { data, error } = await client().rpc('publish_editor_draft', {p_entity:entity,p_entity_id:id,p_expected_revision:revision});
  if (error) throw error;
  if (!data || String(data.id)!==id || !Number.isInteger(data.revision)) {
    throw new Error('Could not verify publication. Refresh before retrying.');
  }
  return data as Payload;
}
/** Where every show is now, read just before publishing. */
export async function currentSpots() {
  const { data, error } = await client().from('anime').select('id,collection_id,sort_order,revision,deleted_at');
  if (error) throw error;
  return (data ?? []).filter(row => !row.deleted_at).map(row => ({
    id: String(row.id), collectionId: String(row.collection_id), sortOrder: Number(row.sort_order), revision: Number(row.revision),
  }));
}
/** Save a new order for a shelf. The database moves every show at once, or none. */
export async function arrangeShelf(collectionId: string, moves: { id: string; revision: number; spot: number }[]) {
  const { error } = await client().rpc('arrange_shelf', { p_collection_id: collectionId, p_moves: moves });
  if (error) throw error;
}
