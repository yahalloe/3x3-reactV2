import { useEffect, useRef } from 'react';
export function ConfirmDialog({title,children,confirm='Continue',onCancel,onConfirm}:{title:string;children:React.ReactNode;confirm?:string;onCancel:()=>void;onConfirm:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const trigger=document.activeElement;const dialog=ref.current;dialog?.showModal();return()=>{dialog?.close();if(trigger instanceof HTMLElement)trigger.focus();};},[]);
  return <dialog ref={ref} aria-labelledby="confirmation-title" onCancel={e=>{e.preventDefault();onCancel();}} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-white/15 bg-zinc-900 p-6 text-zinc-100 backdrop:bg-black/70"><h2 id="confirmation-title" className="text-xl font-bold">{title}</h2><div className="my-5 text-sm leading-7 text-zinc-300">{children}</div><div className="flex justify-end gap-4"><button autoFocus type="button" className="editor-secondary-button" onClick={onCancel}>Cancel</button><button type="button" className="admin-button" onClick={onConfirm}>{confirm}</button></div></dialog>;
}
