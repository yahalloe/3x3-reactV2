import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Anime } from "../content/ContentProvider";
import { collectionPath } from "../lib/publicNavigation";
import { preferredCover } from "../lib/covers";
import { responsivePoster } from "../lib/responsive";

async function renderBoard(slots: (Anime | undefined)[]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1200;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#131313";
  ctx.fillRect(0, 0, 1200, 1200);
  await Promise.all(slots.map(async (item, i) => {
    const x = (i % 3) * 400 + 4, y = Math.floor(i / 3) * 400 + 4;
    if (!item) {
      ctx.fillStyle = "#282626";
      ctx.fillRect(x,y,392,392);
      ctx.fillStyle = "#ffd0c2";
      ctx.font = "24px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("Coming soon",x+196,y+196);
      return;
    }
    const source = preferredCover(item.slug,item.cardImageUrl,item.artworkLocked) || item.cardImageUrl;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = responsivePoster(source)?.src ?? source;
    await img.decode();
    const size = Math.min(img.naturalWidth,img.naturalHeight);
    ctx.drawImage(img,(img.naturalWidth-size)*(item.focalX??50)/100,
      (img.naturalHeight-size)*(item.focalY??50)/100,size,size,x,y,392,392);
  }));
  return new Promise<Blob>((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/jpeg", .92));
}

export function ShelfActions({slug, slots}: {slug:string; slots:(Anime|undefined)[]}) {
  const navigate = useNavigate();
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const items = slots.filter((a): a is Anime => !!a);
  const path = slug === "favorites" ? "/?shelf=favorites" : collectionPath(slug);
  const url = new URL(path,"https://yahallo.me").href;
  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const blob = await renderBoard(slots);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "yahallo-"+slug+".jpg";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),30000);
    } catch {
      setMessage("Some artwork could not be exported. You can still share the link.");
    } finally { setBusy(false); }
  }
  if (!items.length) return null;
  return <div className="shelf-actions">
    <button type="button" onClick={() => navigate("/anime/"+items[Math.floor(Math.random()*items.length)].slug)}>Shuffle</button>
    <button type="button" onClick={() => {setMessage("");dialog.current?.showModal();}}>Share</button>
    <dialog ref={dialog} aria-label="Share collection" onClick={e=>e.stopPropagation()}>
      <div className="flex items-center justify-between gap-4"><h2>Share this 3×3</h2>
        <button type="button" onClick={()=>dialog.current?.close()}>Close</button></div>
      <p>Numbers show positions, not rankings.</p>
      <input aria-label="Collection URL" readOnly value={url} onFocus={e=>e.target.select()}/>
      <button type="button" onClick={async()=>{
        try { await navigator.clipboard.writeText(url); setMessage("Link copied."); }
        catch { setMessage("Select the link above to copy it."); }
      }}>Copy link</button>
      <button type="button" disabled={busy} onClick={download}>{busy?"Preparing…":"Download image"}</button>
      <p role="status">{message}</p>
    </dialog>
  </div>;
}
