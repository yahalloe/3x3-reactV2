import { supabase } from './supabase';
export type Entity = 'anime' | 'collections' | 'site_settings';
export type Payload = Record<string, unknown>;
export interface Draft { payload: Payload; base_revision: number; revision: number }
export function recoveryKey(account: string, entity: Entity, id: string) {
  return `archive:editor-draft:v1:${account}:${entity}:${id}`;
}
// A cloud revision newer than the local draft means another tab (or history restore)
// has superseded it. Never silently recover the older local copy over that revision.
export function recoveryCandidate(local: Draft | null, cloud: Draft | null) {
  return local && (!cloud || (local.revision >= cloud.revision && local.base_revision === cloud.base_revision)) ? local : cloud;
}
export function errorMessage(error: unknown) {
  const message = error && typeof error === 'object' && 'message' in error
    ? String(error.message) : 'Unable to save. Your draft has been kept.';
  if (message.includes('active_slot_unique')) return 'That spot was taken in another tab. Refresh and choose another spot.';
  if (message.includes('anime_slug_key')) return 'That URL slug is already in use. Choose another in Details.';
  return message;
}
export async function loadDraft(entity: Entity, id: string): Promise<Draft | null> {
  if (!supabase) throw new Error('Content service unavailable');
  const { data, error } = await supabase.from('editor_drafts').select('payload,base_revision,revision').eq('entity', entity).eq('entity_id', id).maybeSingle();
  if (error) throw error;
  return data;
}
export async function writeDraft(entity: Entity, id: string, payload: Payload, base: number, revision: number) {
  if (!supabase) throw new Error('Content service unavailable');
  const { data, error } = await supabase.rpc('save_editor_draft', {p_entity:entity,p_entity_id:id,p_payload:payload,p_base_revision:base,p_expected_revision:revision});
  if (error) throw error;
  return Number(data);
}
export async function publishDraft(entity: Entity, id: string, revision: number) {
  if (!supabase) throw new Error('Content service unavailable');
  const { data, error } = await supabase.rpc('publish_editor_draft', {p_entity:entity,p_entity_id:id,p_expected_revision:revision});
  if (error) throw error;
  if (!data || String(data.id)!==id || !Number.isInteger(data.revision)) {
    throw new Error('Could not verify publication. Refresh before retrying.');
  }
  return data as Payload;
}
