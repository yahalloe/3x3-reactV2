import { editorTick } from "../../lib/editorHaptics";
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadDraft, writeDraft, publishDraft, errorMessage, recoveryKey, recoveryCandidate, type Entity, type Payload, type Draft } from '../../lib/editorDrafts';
import { supabase } from '../../lib/supabase';
import { ConfirmDialog } from './ConfirmDialog';

interface ShowControls {
  saved: (ready:boolean) => void;
  published: boolean;
  destination: string;
  position: number;
  blocker: {label:string; hint:string} | null;
  fixBlocker: () => void;
  changePlacement: () => void;
}

// Mount with an entity/id/revision key. Draft data is never used by public pages.
export function DraftBar({entity,id,account,payload,baseRevision,dirty,onRestore,onPublished,onPublishing,validate,show}:{show?:ShowControls;entity:Entity;id:string;account:string;payload:Payload;baseRevision:number;dirty:boolean;onRestore:(payload:Payload)=>void;onPublished:(revision:number,visible?:boolean)=>Promise<void>;onPublishing?:(busy:boolean)=>void;validate?:()=>string|null}) {
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('Checking saved drafts…');
  const [recovery,setRecovery]=useState<Draft|null>(null),[confirm,setConfirm]=useState(false);
  const [hiding,setHiding]=useState(false);
  const [failed,setFailed]=useState(false);
  const [reload,setReload]=useState(0);
  const [loadFailed,setLoadFailed]=useState(false);
  const version=useRef(0),base=useRef(baseRevision),lock=useRef(false),saved=useRef('');
  const encoded=JSON.stringify(payload);
  const reportSaved = show?.saved;
  const synced = !dirty || (ready && !failed && !busy && saved.current === encoded);
  useEffect(() => {
    if (synced || recovery) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [synced,recovery]);
  useEffect(() => { reportSaved?.(synced); }, [reportSaved,synced]);
  const key=recoveryKey(account,entity,id);

  useEffect(()=>{
    let active=true;
    void loadDraft(entity,id).then(draft=>{
      if(!active)return;
      version.current=draft?.revision??0;
      let local:Draft|null=null;
      try { const value=JSON.parse(localStorage.getItem(key)??'null'); if(value && value.payload && typeof value.payload==='object' && !Array.isArray(value.payload) && Number.isInteger(value.base_revision) && Number.isInteger(value.revision))local=value; } catch { /* Optional local recovery. */ }
      const candidate=recoveryCandidate(local,draft);
      if(candidate){setRecovery(candidate);setMessage('A saved draft is available. Review it before editing.');}
      else {setReady(true);setMessage('');}
    }).catch(error=>{if(active){setLoadFailed(true);setMessage(errorMessage(error));}});
    return()=>{active=false;};
  },[entity,id,key,reload]);
  const save=useCallback(async(data:Payload=JSON.parse(encoded))=>{
    if(lock.current||!ready)return false;
    lock.current=true;setBusy(true);setFailed(false);
    try {version.current=await writeDraft(entity,id,data,base.current,version.current);saved.current=encoded;try{localStorage.setItem(key,JSON.stringify({payload:JSON.parse(encoded),base_revision:base.current,revision:version.current}));}catch{}setMessage('Draft saved');return true;}
    catch(error){setFailed(true);saved.current=encoded;setMessage(errorMessage(error));return false;}
    finally{lock.current=false;setBusy(false);}
  },[encoded,entity,id,key,ready]);
  useEffect(()=>{
    if(!ready||!dirty||busy||confirm||saved.current===encoded)return;
    setMessage('Saving draft…');setFailed(false);
    const draft={payload:JSON.parse(encoded),base_revision:base.current,revision:version.current};
    try {localStorage.setItem(key,JSON.stringify(draft));}catch {setMessage('Local recovery unavailable. Keep this tab open until the draft is saved.');}
    const timer=setTimeout(()=>{void save();},1000);
    return()=>clearTimeout(timer);
  },[encoded,dirty,ready,busy,confirm,key,save]);
  const publish=async()=>{
    setConfirm(false);
    const issue=validate?.();if(issue){setMessage(issue);return;}
    onPublishing?.(true);
    if(!(await save(show ? {...payload,is_published:!hiding} : payload))){onPublishing?.(false);return;}
    lock.current=true;setBusy(true);
    try {const row=await publishDraft(entity,id,version.current);version.current=0;try{localStorage.removeItem(key);}catch{};setReady(false);await onPublished(Number(row.revision),show ? !hiding : undefined);setMessage('Published successfully.');}
    catch(error){setFailed(true);setMessage(errorMessage(error));}
    finally{lock.current=false;setBusy(false);onPublishing?.(false);}
  };
  const action = show?.published ? "Publish changes" : "Publish show";
  const current = show?.published && !dirty && !recovery && !failed;
  const place = show?.destination && show.position > 0 ? show.destination + " · Spot " + show.position : "";
  return <div className="draft-controls grid gap-3 border-t border-white/10 pt-4">
    {show && !recovery && ready ? <>
      <div className="save-info" role="status">
        <strong>{failed ? message : busy ? "Saving…" : (!dirty && !current && baseRevision > 0 ? "Hidden" : dirty ? message : "") || (current ? "Published" : "Drafts save automatically")}</strong>
        {!failed && <span>{show.blocker?.hint || (current ? "Your show is in the archive." : show.published ? "Visitors still see the previous version." : "Private until you publish.")}</span>}
        {!show.blocker && <button type="button" className="place-link" onClick={show.changePlacement}>{place} · Edit</button>}
      </div>
      <div className="publish-actions">
        {show.published && !dirty && <button type="button" className="editor-text-button" disabled={busy} onClick={()=>{setHiding(true);setConfirm(true);}}>Unpublish</button>}
        {failed && <button type="button" className="editor-secondary-button" onClick={()=>void save()}>Retry save</button>}
        {(!current || show.blocker) && <button type="button" className="admin-button" disabled={busy} onClick={()=>{
          if(show.blocker){show.fixBlocker();return;}
          setHiding(false);setConfirm(true);
        }}>{show.blocker?.label ?? action}</button>}
      </div>
    </> : <p role="status" className="text-sm text-zinc-300">{message || "Drafts save automatically."}</p>}
    {loadFailed && <button type="button" className="editor-secondary-button" onClick={()=>{setLoadFailed(false);setMessage("Checking drafts…");setReload(n=>n+1);}}>Retry</button>}
    {recovery ? <div className="flex flex-wrap gap-3"><button type="button" className="admin-button" onClick={()=>{base.current=recovery.base_revision;onRestore(recovery.payload);setRecovery(null);setReady(true);setMessage('Recovered draft. Review before publishing.');}}>Resume editing</button><button type="button" className="editor-secondary-button" onClick={()=>setConfirm(true)}>Discard draft</button></div> : show ? null : <div className="flex flex-wrap gap-3"><button type="button" disabled={!ready||busy} className="editor-secondary-button" onClick={()=>void save()}>Save draft</button><button type="button" disabled={!ready||busy} className="admin-button" onClick={()=>setConfirm(true)}>{payload.is_published===false?"Save as hidden":"Publish changes"}</button></div>}
    {confirm&&<ConfirmDialog title={recovery?'Discard saved draft?':show?(hiding?'Unpublish this show?':action+'?'):payload.is_published===false?"Save and hide this entry?":"Publish these changes?"} confirm={recovery?'Discard draft':show?(hiding?'Unpublish':action):payload.is_published===false?'Save as hidden':'Publish'} onCancel={()=>setConfirm(false)} onConfirm={()=>{
      if(!recovery){editorTick();void publish();return;}
      void (async()=>{setConfirm(false);const result=await supabase?.from('editor_drafts').delete().eq('entity',entity).eq('entity_id',id).eq('revision',version.current).select('revision');if(result?.error){setMessage(errorMessage(result.error));return;} if(version.current>0&&!result?.data?.length){setMessage('Draft changed in another tab. Reload before discarding.');return;}try{localStorage.removeItem(key);}catch{}version.current=0;base.current=baseRevision;setRecovery(null);setReady(true);setMessage("");})();
    }}>{recovery?'This removes your saved draft, not the published record.':show?<div className="publish-review">
        <strong>{String(payload.title)}</strong>
        {hiding ? <p>This keeps the show in your library. Static pages and previews may remain visible until the rebuild finishes.</p> :
          <><p>{place}</p><p>The archive updates when saved. Static pages and previews follow after the rebuild.</p></>}
      </div>:payload.is_published===false?'This entry will be hidden from the public archive.':'The public site will use this version. The previous published version will remain in history.'}</ConfirmDialog>}
  </div>;
}
