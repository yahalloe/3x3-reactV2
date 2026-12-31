import { useEffect, useState, type ReactNode } from 'react';
import { type Anime, type Collection } from '../../content/ContentProvider';
import { supabase } from '../../lib/supabase';
import { preferredCover } from '../../lib/covers';
import type { Draft } from '../../lib/draftStore';
import { errorMessage, loadDraft, writeDraft, type Entity, type Payload } from '../../lib/editorDrafts';
import { ConfirmDialog } from './ConfirmDialog';
import { Cover } from './EditorControls';
import { EditorIcon } from './EditorIcon';

type History = { id: number; entity: Entity; entity_id: string; payload: Payload; saved_at: string };
type Action = { title: string; confirm: string; body: string; run: () => Promise<void> };

const when = (date: string) => new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function RecoveryPanel({ anime, collections, drafts, refresh, onOpen, onRestored, onDiscard }: {
  /** Everything, including what is in Trash. */
  anime: Anime[]; collections: Collection[]; drafts: Draft[];
  refresh: () => Promise<void>; onOpen: (entity: Entity, id: string) => void;
  /** An earlier version is in your draft now, so read it again and open it. */
  onRestored: (entity: Entity, id: string) => Promise<void>;
  onDiscard: (key: string) => Promise<boolean>;
}) {
  const [history, setHistory] = useState<History[]>([]);
  const [shown, setShown] = useState(8);
  const [message, setMessage] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let valid = true;
    void supabase.from('content_revisions').select('*').order('id', { ascending: false }).limit(50).then(({ data, error }) => {
      if (!valid) return;
      if (error) setMessage(errorMessage(error));
      else setHistory(data ?? []);
    });
    return () => { valid = false; };
  }, [anime, collections]);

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
    setMessage(`${item.title} is back, hidden from visitors. Open it and turn on ${entity === 'anime' ? '“Show on your site”' : '“Show this collection to visitors”'} when it’s ready.`);
  };
  const restoreVersion = async (version: History) => {
    if (!supabase) return;
    const current = await supabase.from(version.entity).select('revision').eq('id', version.entity_id).single();
    if (current.error) throw current.error;
    const draft = await loadDraft(version.entity, version.entity_id);
    await writeDraft(version.entity, version.entity_id, version.payload, current.data.revision, draft?.revision ?? 0);
    await onRestored(version.entity, version.entity_id);
  };

  // Drafts and old versions can hold only some of the fields, so fall back to the record itself.
  const describe = (entity: Entity, id: string, payload: Payload) => {
    if (entity === 'site_settings') return { title: 'Site text' };
    if (entity === 'collections') {
      const saved = collections.find(c => c.id === id);
      return { title: saved?.slug === 'favorites' ? 'Homepage introduction' : String(payload.title || saved?.title || 'Untitled collection') };
    }
    const saved = anime.find(a => a.id === id);
    const cover = String(payload.card_image_url || saved?.cardImageUrl || '');
    return {
      title: String(payload.title || saved?.title || 'Untitled show'),
      cover: preferredCover(saved?.slug ?? '', cover, payload.artwork_locked === true) ?? cover,
    };
  };
  const row = (key: string, entity: Entity, { title, cover }: { title: string; cover?: string }, detail: string, actions: ReactNode) =>
    <li key={key}>
      {cover ? <Cover src={cover} title="" /> : <span className="recovery-blank"><EditorIcon name={entity === 'site_settings' ? 'text' : entity === 'anime' ? 'picture' : 'grid'} /></span>}
      <div><strong>{title}</strong><span className="field-hint">{detail}</span></div>
      <div className="recovery-actions">{actions}</div>
    </li>;
  const trash = [...anime, ...collections].filter(item => item.deletedAt);

  return <section className="page recovery" aria-labelledby="recovery-heading">
    <h1 id="recovery-heading">Drafts</h1>
    <p className="page-lead">Work you haven’t published yet, earlier versions, and Trash.</p>
    <p role="status" className="recovery-message">{message}</p>
    <div className="card">
      <h2>Your drafts</h2>
      {!drafts.length && <p className="field-hint">No drafts. Everything you’ve changed is published.</p>}
      <ul>{[...drafts].sort((a, b) => b.updated.localeCompare(a.updated)).map(draft => {
        const item = describe(draft.entity, draft.id, draft.payload);
        return row(draft.key, draft.entity, item, 'Edited ' + when(draft.updated), <>
          <button type="button" className="editor-text-button" aria-label={'Discard draft of ' + item.title} onClick={() => setAction({
            title: `Discard your draft of ${item.title}?`, confirm: 'Discard',
            body: 'The published version stays as it is. A show that was never published is deleted for good.',
            run: async () => { setMessage(await onDiscard(draft.key) ? 'Draft discarded.' : 'The draft could not be discarded. Try again.'); },
          })}>Discard</button>
          <button type="button" className="editor-secondary-button" aria-label={'Continue ' + item.title} onClick={() => onOpen(draft.entity, draft.id)}>Continue</button>
        </>);
      })}</ul>
    </div>
    <div className="card">
      <h2>Trash</h2>
      {!trash.length && <p className="field-hint">Trash is empty.</p>}
      <ul>{trash.map(item => {
        const entity = 'collectionId' in item ? 'anime' : 'collections';
        return row(item.id, entity, { title: item.title, cover: 'collectionId' in item ? item.cardImageUrl : undefined }, entity === 'anime' ? 'Show' : 'Collection',
          <button type="button" className="editor-secondary-button" aria-label={'Restore ' + item.title} onClick={() => setAction({
            title: `Restore ${item.title}?`, confirm: 'Restore', run: () => restore(entity, item),
            body: 'It comes back hidden, so visitors won’t see it until you publish it.',
          })}>Restore</button>);
      })}</ul>
    </div>
    <div className="card">
      <h2>Earlier versions</h2>
      <p className="field-hint">{history.length ? 'Restoring puts a version in your draft. Visitors see it once you publish.' : 'Versions show up here after you publish a change.'}</p>
      <ul>{history.slice(0, shown).map(version => {
        const item = describe(version.entity, version.entity_id, version.payload);
        return row(String(version.id), version.entity, item, 'Replaced ' + when(version.saved_at),
          <button type="button" className="editor-secondary-button" aria-label={`Restore ${item.title} to a draft`} onClick={() => setAction({
            title: `Restore this version of ${item.title}?`, confirm: 'Restore', run: () => restoreVersion(version),
            body: 'It replaces your saved draft, if you have one. The live version stays the same until you publish.',
          })}>Restore</button>);
      })}</ul>
      {history.length > shown && <button type="button" className="editor-text-button" onClick={() => setShown(history.length)}>Show {history.length - shown} more</button>}
    </div>
    {action && <ConfirmDialog title={action.title} confirm={busy ? 'Working…' : action.confirm} onCancel={() => { if (!busy) setAction(null); }} onConfirm={() => {
      if (busy) return;
      setBusy(true);
      setMessage('');
      void action.run().catch(cause => setMessage(errorMessage(cause))).finally(() => { setBusy(false); setAction(null); });
    }}>{action.body}</ConfirmDialog>}
  </section>;
}
