import { useEffect, useRef, useState } from 'react';
import { loadDraft, writeDraft, publishDraft, errorMessage, recoveryKey, recoveryCandidate, type Entity, type Payload, type Draft } from '../../lib/editorDrafts';
import { supabase } from '../../lib/supabase';
import { ConfirmDialog } from './ConfirmDialog';

// Mount with an entity/id/revision key. Draft data is never used by public pages.
export function DraftBar({entity,id,account,payload,baseRevision,dirty,onRestore,onPublished,onPublishing,validate}:{entity:Entity;id:string;account:string;payload:Payload;baseRevision:number;dirty:boolean;onRestore:(payload:Payload)=>void;onPublished:(revision:number)=>Promise<void>;onPublishing?:(busy:boolean)=>void;validate?:()=>string|null}) {
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('Checking saved drafts…');
  const [recovery,setRecovery]=useState<Draft|null>(null),[confirm,setConfirm]=useState(false);
  const version=useRef(0),base=useRef(baseRevision),lock=useRef(false),saved=useRef('');
  const key=recoveryKey(account,entity,id);
  const encoded=JSON.stringify(payload);
  useEffect(()=>{
    let active=true;
    void loadDraft(entity,id).then(draft=>{
      if(!active)return;
      version.current=draft?.revision??0;
      let local:Draft|null=null;
      try { const value=JSON.parse(localStorage.getItem(key)??'null'); if(value && value.payload && typeof value.payload==='object' && !Array.isArray(value.payload) && Number.isInteger(value.base_revision) && Number.isInteger(value.revision))local=value; } catch { /* Optional local recovery. */ }
      const candidate=recoveryCandidate(local,draft);
      if(candidate){setRecovery(candidate);setMessage('A saved draft is available. Review it before editing.');}
      else {setReady(true);setMessage('Changes are saved as drafts, not published.');}
    }).catch(error=>{if(active)setMessage(errorMessage(error));});
    return()=>{active=false;};
  },[entity,id,key]);
  useEffect(()=>{
    if(!ready||!dirty||busy||confirm||saved.current===encoded)return;
    const draft={payload,base_revision:base.current,revision:version.current};
    try {localStorage.setItem(key,JSON.stringify(draft));}catch {setMessage('Local recovery unavailable. Keep this tab open until the draft is saved.');}
    const timer=setTimeout(()=>{void save();},1000);
    return()=>clearTimeout(timer);
  },[encoded,dirty,ready,busy,confirm]);
  const save=async()=>{
    if(lock.current||!ready)return false;
    lock.current=true;setBusy(true);
    try {version.current=await writeDraft(entity,id,payload,base.current,version.current);saved.current=encoded;try{localStorage.setItem(key,JSON.stringify({payload,base_revision:base.current,revision:version.current}));}catch{}setMessage('Draft saved. The live site is unchanged.');return true;}
    catch(error){saved.current=encoded;setMessage(errorMessage(error));return false;}
    finally{lock.current=false;setBusy(false);}
  };
  const publish=async()=>{
    setConfirm(false);
    const issue=validate?.();if(issue){setMessage(issue);return;}
    onPublishing?.(true);
    if(!(await save())){onPublishing?.(false);return;}
    lock.current=true;setBusy(true);
    try {const row=await publishDraft(entity,id,version.current);version.current=0;try{localStorage.removeItem(key);}catch{};setReady(false);await onPublished(Number(row.revision));setMessage('Published successfully.');}
    catch(error){setMessage(errorMessage(error));}
    finally{lock.current=false;setBusy(false);onPublishing?.(false);}
  };
  return <div className="draft-controls grid gap-3 border-t border-white/10 pt-4">
    <p role="status" className="text-sm text-zinc-300">{message}</p>
    {recovery ? <div className="flex flex-wrap gap-3"><button type="button" className="admin-button" onClick={()=>{base.current=recovery.base_revision;onRestore(recovery.payload);setRecovery(null);setReady(true);setMessage('Recovered draft. Review before publishing.');}}>Recover draft</button><button type="button" className="editor-secondary-button" onClick={()=>setConfirm(true)}>Discard draft</button></div> : <div className="flex flex-wrap gap-3"><button type="button" disabled={!ready||busy} className="editor-secondary-button" onClick={()=>void save()}>Save draft</button><button type="button" disabled={!ready||busy} className="admin-button" onClick={()=>setConfirm(true)}>{payload.is_published===false?"Save as hidden":"Publish changes"}</button></div>}
    {confirm&&<ConfirmDialog title={recovery?'Discard saved draft?':payload.is_published===false?"Save and hide this entry?":"Publish these changes?"} confirm={recovery?'Discard draft':payload.is_published===false?'Save as hidden':'Publish'} onCancel={()=>setConfirm(false)} onConfirm={()=>{
      if(!recovery){void publish();return;}
      void (async()=>{setConfirm(false);const result=await supabase?.from('editor_drafts').delete().eq('entity',entity).eq('entity_id',id).eq('revision',version.current).select('revision');if(result?.error){setMessage(errorMessage(result.error));return;} if(version.current>0&&!result?.data?.length){setMessage('Draft changed in another tab. Reload before discarding.');return;}try{localStorage.removeItem(key);}catch{}version.current=0;base.current=baseRevision;setRecovery(null);setReady(true);})();
    }}>{recovery?'This removes your saved draft, not the published record.':payload.is_published===false?'This entry will be hidden from the public archive.':'The public site will use this version. The previous published version will remain in history.'}</ConfirmDialog>}
  </div>;
}
