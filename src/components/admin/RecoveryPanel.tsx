import { useEffect, useState } from 'react';
import { type Anime, type Collection } from '../../content/ContentProvider';
import { supabase } from '../../lib/supabase';
import { preferredCover } from '../../lib/covers';
import { deleteDraft, errorMessage, loadDraft, recoveryKey, writeDraft, type Entity, type Payload, type SavedDraft } from '../../lib/editorDrafts';
import { ConfirmDialog } from './ConfirmDialog';
import { Cover } from './EditorControls';

type History = { id: number; entity: Entity; entity_id: string; payload: Payload; saved_at: string };
type Action = { title: string; confirm: string; body: string; run: () => Promise<void> };

const when = (date: string) => new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function RecoveryPanel({ active, account, anime, collections, drafts, refresh, onDraft, onDiscarded }: {
  active: boolean; account: string; anime: Anime[]; collections: Collection[]; drafts: SavedDraft[];
  refresh: () => Promise<void>; onDraft: (entity: Entity, id: string) => void;
  onDiscarded: (entity: Entity, id: string) => Promise<void>;
}) {
  const [history, setHistory] = useState<History[]>([]);
  const [shown, setShown] = useState(8);
  const [message, setMessage] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!active || !supabase) return;
    let valid = true;
    void supabase.from('content_revisions').select('*').order('id', { ascending: false }).limit(50).then(({ data, error }) => {
      if (!valid) return;
      if (error) setMessage(errorMessage(error));
      else setHistory(data ?? []);
    });
    return () => { valid = false; };
  }, [active, anime, collections]);

  const restore = async (entity: 'anime' | 'collections', item: Anime | Collection) => {
    if (!supabase) return;
    let position = item.sortOrder;
    if (entity === 'anime') {
      const entry = item as Anime;
      const occupied = new Set(anime.filter(a => !a.deletedAt && a.collectionId === entry.collectionId).map(a => a.sortOrder));
      if (occupied.has(position)) position = Array.from({ length: 9 }, (_, i) => i).find(i => !occupied.has(i)) ?? -1;
      if (position < 0) { setMessage('This collection is full. Move a title to another collection or Trash, then restore this one.'); return; }
    } else if ((item as Collection).slug !== 'favorites') {
      const used = new Set(collections.filter(c => !c.deletedAt).map(c => c.sortOrder));
      if (used.has(position)) position = Array.from({ length: 9 }, (_, i) => i + 1).find(i => !used.has(i)) ?? -1;
      if (position < 1) { setMessage('All nine collection spots are taken. Free a spot before restoring.'); return; }
    }
    const result = await supabase.from(entity).update({ deleted_at: null, is_published: false, sort_order: position }).eq('id', item.id).eq('revision', item.revision ?? 1).select('id').single();
    if (result.error) throw result.error;
    await refresh();
    setMessage('Restored as unpublished. Review it in the editor before publishing.');
  };
  const restoreVersion = async (version: History) => {
    if (!supabase) return;
    const current = await supabase.from(version.entity).select('revision').eq('id', version.entity_id).single();
    if (current.error) throw current.error;
    const draft = await loadDraft(version.entity, version.entity_id);
    await writeDraft(version.entity, version.entity_id, version.payload, current.data.revision, draft?.revision ?? 0);
    onDraft(version.entity, version.entity_id);
  };
  const discard = async (draft: SavedDraft) => {
    await deleteDraft(draft.entity, draft.entity_id, draft.revision);
    try { localStorage.removeItem(recoveryKey(account, draft.entity, draft.entity_id)); } catch { /* Optional local recovery. */ }
    await onDiscarded(draft.entity, draft.entity_id);
    setMessage('Draft discarded.');
  };

  // Drafts and old versions can hold only some of the fields, so fall back to the record itself.
  const describe = (entity: Entity, id: string, payload: Payload) => {
    if (entity === 'site_settings') return { title: 'Site text' };
    if (entity === 'collections') {
      const saved = collections.find(c => c.id === id);
      return { title: saved?.slug === 'favorites' ? 'Main 3×3 description' : String(payload.title || saved?.title || 'Untitled collection') };
    }
    const saved = anime.find(a => a.id === id);
    const cover = String(payload.card_image_url || saved?.cardImageUrl || '');
    return {
      title: String(payload.title || saved?.title || 'Untitled show'),
      cover: preferredCover(saved?.slug ?? '', cover, payload.artwork_locked === true) ?? cover,
    };
  };
  const row = (key: string, { title, cover }: { title: string; cover?: string }, detail: string, actions: React.ReactNode) =>
    <li key={key}>
      {cover ? <Cover src={cover} title="" /> : <span className="recovery-blank" aria-hidden="true" />}
      <div><strong>{title}</strong><span className="field-hint">{detail}</span></div>
      <div className="recovery-actions">{actions}</div>
    </li>;
  const trash = [...anime, ...collections].filter(item => item.deletedAt);

  return <section className="admin-panel recovery">
    <h2>Drafts, history &amp; Trash</h2>
    <p role="status" className="recovery-message">{message}</p>
    <h3>Your saved drafts</h3>
    {!drafts.length && <p className="field-hint">No saved drafts.</p>}
    <ul>{drafts.map(draft => {
      const item = describe(draft.entity, draft.entity_id, draft.payload);
      return row(draft.entity + draft.entity_id, item, 'Edited ' + when(draft.updated_at), <>
        <button type="button" className="editor-text-button" aria-label={'Discard draft of ' + item.title} onClick={() => setAction({
          title: `Discard your draft of ${item.title}?`, confirm: 'Discard', run: () => discard(draft),
          body: 'The published version stays as it is. A show that was never published is deleted for good.',
        })}>Discard</button>
        <button type="button" className="editor-secondary-button" aria-label={'Continue ' + item.title} onClick={() => onDraft(draft.entity, draft.entity_id)}>Continue</button>
      </>);
    })}</ul>
    <h3>Trash</h3>
    {!trash.length && <p className="field-hint">Trash is empty.</p>}
    <ul>{trash.map(item => {
      const show = 'collectionId' in item;
      return row(item.id, { title: item.title, cover: show ? item.cardImageUrl : undefined }, show ? 'Show' : 'Collection',
        <button type="button" className="editor-secondary-button" onClick={() => setAction({
          title: `Restore ${item.title}?`, confirm: 'Restore', run: () => restore(show ? 'anime' : 'collections', item),
          body: 'It comes back hidden, so visitors won’t see it until you publish it.',
        })}>Restore unpublished</button>);
    })}</ul>
    <h3>Previous published versions</h3>
    <p className="field-hint">Restoring puts a version in your draft. Nothing is republished until you choose to.</p>
    <ul>{history.slice(0, shown).map(version => {
      const item = describe(version.entity, version.entity_id, version.payload);
      return row(String(version.id), item, 'Replaced ' + when(version.saved_at),
        <button type="button" className="editor-secondary-button" onClick={() => setAction({
          title: `Restore this version of ${item.title}?`, confirm: 'Restore', run: () => restoreVersion(version),
          body: 'It replaces your saved draft, if you have one. The live version stays the same until you publish.',
        })}>Restore to draft</button>);
    })}</ul>
    {history.length > shown && <button type="button" className="editor-text-button" onClick={() => setShown(history.length)}>Show {history.length - shown} more</button>}
    {action && <ConfirmDialog title={action.title} confirm={busy ? 'Working…' : action.confirm} onCancel={() => { if (!busy) setAction(null); }} onConfirm={() => {
      if (busy) return;
      setBusy(true);
      setMessage('');
      void action.run().catch(cause => setMessage(errorMessage(cause))).finally(() => { setBusy(false); setAction(null); });
    }}>{action.body}</ConfirmDialog>}
  </section>;
}
