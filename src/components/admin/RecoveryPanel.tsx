import { useEffect, useState } from 'react';
import { type Anime, type Collection } from '../../content/ContentProvider';
import { supabase } from '../../lib/supabase';
import { errorMessage, loadDraft, writeDraft, type Entity, type Payload } from '../../lib/editorDrafts';
import { ConfirmDialog } from './ConfirmDialog';
type SavedDraft={entity:Entity;entity_id:string;payload:Payload;updated_at:string};
type History={id:number;entity:Entity;entity_id:string;payload:Payload;saved_at:string};
export function RecoveryPanel({active,anime,collections,refresh,onDraft}:{active:boolean;anime:Anime[];collections:Collection[];refresh:()=>Promise<void>;onDraft:(entity:Entity,id:string,payload:Payload)=>void}) {
  const [drafts,setDrafts]=useState<SavedDraft[]>([]),[history,setHistory]=useState<History[]>([]),[message,setMessage]=useState('');
  const [action,setAction]=useState<{title:string;run:()=>Promise<void>}|null>(null);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{if(!active||!supabase)return;let valid=true;void Promise.all([supabase.from('editor_drafts').select('*').order('updated_at',{ascending:false}),supabase.from('content_revisions').select('*').order('id',{ascending:false}).limit(50)]).then(([d,h])=>{if(!valid)return;if(d.error||h.error){setMessage(errorMessage(d.error??h.error));return;}setDrafts(d.data??[]);setHistory(h.data??[]);});return()=>{valid=false;};},[active,anime,collections]);
  const restore=async(entity:'anime'|'collections',item:Anime|Collection)=>{
    if(!supabase)return;
    let position=item.sortOrder;
    if(entity==='anime') {
      const entry=item as Anime;
      const occupied=new Set(anime.filter(a=>!a.deletedAt&&a.collectionId===entry.collectionId).map(a=>a.sortOrder));
      if(occupied.has(position))position=Array.from({length:9},(_,i)=>i).find(i=>!occupied.has(i))??-1;
      if(position<0){setMessage('This collection is full. Move a title to another collection or Trash, then restore this one.');return;}
    }
    else if ((item as Collection).slug !== 'favorites') {
      const used = new Set(collections.filter(c => !c.deletedAt).map(c => c.sortOrder));
      if (used.has(position)) position = Array.from({length:9},(_,i)=>i+1).find(i=>!used.has(i)) ?? -1;
      if (position < 1) { setMessage('All nine collection spots are taken. Free a spot before restoring.'); return; }
    }
    const result=await supabase.from(entity).update({deleted_at:null,is_published:false,sort_order:position}).eq('id',item.id).eq('revision',item.revision??1).select('id').single();
    if(result.error)throw result.error;
    await refresh();setMessage('Restored as unpublished. Review it in the editor before publishing.');
  };
  return <section className="admin-panel"><h2>Drafts, history &amp; Trash</h2><p role="status" className="my-4 text-sm text-amber-200">{message}</p>
    <h3 className="mt-6 font-bold">Your saved drafts</h3>{!drafts.length&&<p className="my-3 text-sm text-zinc-400">No saved drafts.</p>}{drafts.map(d=><button type="button" key={d.entity+':'+d.entity_id} className="text-link block my-2" onClick={()=>onDraft(d.entity,d.entity_id,d.payload)}>{d.entity==="collections" && collections.some(c=>c.id===d.entity_id && c.slug==="favorites") ? "Main 3×3 description" : String(d.payload.title??d.payload.home_title??d.entity)} · {new Date(d.updated_at).toLocaleString()}</button>)}
    <h3 className="mt-6 font-bold">Trash</h3>{[...anime,...collections].filter(a=>a.deletedAt).map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 py-3"><span>{item.title}</span><button type="button" className="editor-secondary-button" onClick={()=>setAction({title:`Restore ${item.title}?`,run:()=>restore('collectionId' in item?'anime':'collections',item)})}>Restore unpublished</button></div>)}
    <h3 className="mt-6 font-bold">Previous published versions</h3><p className="my-3 text-sm text-zinc-400">Restore a version into a draft first. Nothing is republished automatically.</p>{history.map(h=><div key={h.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 py-3"><span className="text-sm">{String(h.payload.title??h.payload.home_title??h.entity)} · {new Date(h.saved_at).toLocaleString()}</span><button type="button" className="editor-secondary-button" onClick={()=>setAction({title:'Restore this version as your draft?',run:async()=>{if(!supabase)return;const current=await supabase.from(h.entity).select('revision').eq('id',h.entity_id).single();if(current.error)throw current.error;const draft=await loadDraft(h.entity,h.entity_id);await writeDraft(h.entity,h.entity_id,h.payload,current.data.revision,draft?.revision??0);onDraft(h.entity,h.entity_id,h.payload);}})}>Restore to draft</button></div>)}
    {action&&<ConfirmDialog title={action.title} confirm={busy?'Working…':'Restore'} onCancel={()=>{if(!busy)setAction(null);}} onConfirm={()=>{if(busy)return;setBusy(true);void action.run().catch(e=>setMessage(errorMessage(e))).finally(()=>{setBusy(false);setAction(null);});}}>This may replace your saved draft for this record. The live version is unchanged until you publish.</ConfirmDialog>}
  </section>;
}
