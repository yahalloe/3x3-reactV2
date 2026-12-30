import { hapticTick } from "../../lib/haptics";
import { useEffect, type ReactNode } from "react";
import { responsivePoster } from "../../lib/responsive";
import { positionIsAvailable } from "../../lib/adminModel";

export function Cover({ src, title, className = "" }: { src?: string | null; title: string; className?: string }) {
  return <img loading="lazy" src={responsivePoster(src??undefined)?.src || src || "/anime/question.webp"} alt={title} className={`bg-zinc-800 object-cover ${className}`} onError={(event) => {
    if (event.currentTarget.getAttribute("src") !== "/anime/question.webp") event.currentTarget.src = "/anime/question.webp";
  }} />;
}

export function Field({ label, value, onChange, type = "text", required = true, autoComplete, name, hint }: {
  label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; autoComplete?: string;
  name?: string; hint?: ReactNode;
}) {
  return <label className="editor-label">{label}<input className="admin-input mt-1.5" name={name} type={type} value={value} required={required} autoComplete={autoComplete} onChange={(event) => onChange(event.target.value)} />
    {hint && <span className="field-hint">{hint}</span>}</label>;
}

/** Grows with its text. The wrapper repeats the text invisibly to set the height. */
export function TextArea({ label, value, onChange, rows = 5, placeholder, name }: { label: string; value: string; onChange: (value: string) => void; rows?: number; placeholder?: string; name?: string }) {
  return <label className="editor-label">{label}<span className="grow-text mt-1.5" data-text={value}>
    <textarea name={name} placeholder={placeholder} className="admin-input" rows={rows} value={value} onChange={(event) => onChange(event.target.value)} />
  </span></label>;
}

export function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="mb-5"><h2 className="text-xl font-bold text-white">{title}</h2>{children && <p className="mt-1.5 text-sm leading-6 text-zinc-400">{children}</p>}</div>;
}

const locations = ["Top left", "Top center", "Top right", "Middle left", "Center", "Middle right", "Bottom left", "Bottom center", "Bottom right"];

export function PositionPicker({ items, currentId, value, onChange, cover, title = "Choose a place in the 3×3", children }: {
  items: { id: string; sortOrder: number; title: string; image: string }[]; title?: string; children?: ReactNode;
  cover?: string; currentId: string; value: number; onChange: (position: number) => void;
}) {
  return <fieldset><legend className="editor-label mb-3">{title}</legend>
    <div className="grid max-w-[300px] grid-cols-3 gap-2" aria-label="3 by 3 position picker">
      {locations.map((location, index) => {
        const occupant = items.find((item) => item.sortOrder === index && item.id !== currentId);
        const available = positionIsAvailable(items, index, currentId);
        return <button type="button" key={location} disabled={!available} aria-pressed={value === index} aria-label={`${location}${occupant ? `, occupied by ${occupant.title}` : value === index ? ", selected" : ", available"}`}
          title={occupant ? `Occupied: ${occupant.title}` : location} onClick={() => {hapticTick();onChange(index);}}
          className={`relative aspect-square overflow-hidden rounded-xl border-2 transition ${value === index && available ? "border-coral-300 bg-coral-300/15 ring-2 ring-coral-300/20" : "border-white/10 bg-zinc-900 enabled:hover:border-coral-300/70"}`}>
          {occupant ? <><Cover src={occupant.image} title="" className="absolute inset-0 h-full w-full opacity-35" /><span className="absolute inset-x-1 bottom-1 line-clamp-2 text-[10px] leading-3 text-zinc-200">{occupant.title}</span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute top-2 left-2 h-4 w-4"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></>
            : <>{value===index && cover && <Cover src={cover} title="" className="absolute inset-0 h-full w-full opacity-65"/>}<span className={value === index ? "text-2xl text-coral-300" : "text-xl text-zinc-600"} aria-hidden="true">{value === index ? "✓" : "+"}</span></>}
        </button>;
      })}
    </div><p className="mt-3 text-xs leading-5 text-zinc-400">{value >= 0 ? `Selected: ${locations[value] ?? "choose a valid place"}.` : "This collection is full. Choose another collection or move an existing show."} Taken spots are locked. {children}</p>
  </fieldset>;
}

export interface SaveNotice { kind: "saving" | "success" | "error"; message: string }
export function SaveToast({ notice, onDismiss }: { notice: SaveNotice | null; onDismiss: () => void }) {
  useEffect(() => {
    if (notice?.kind !== "success") return;
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);
  if (!notice) return null;
  return <div className={`fixed bottom-5 right-5 z-50 flex max-w-[calc(100vw-2.5rem)] items-start gap-3 rounded-2xl border p-4 shadow-2xl sm:w-96 ${notice.kind === "error" ? "border-red-400/50 bg-red-950" : "border-coral-300/30 bg-zinc-900"}`} role={notice.kind === "error" ? "alert" : "status"} aria-live="polite">
    {notice.kind === "saving" ? <span aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-coral-300 border-t-transparent" /> : <span aria-hidden="true" className={notice.kind === "success" ? "text-coral-300" : "text-red-300"}>{notice.kind === "success" ? "✓" : "!"}</span>}
    <p className="flex-1 text-sm leading-6">{notice.message}</p>{notice.kind !== "saving" && <button type="button" aria-label="Dismiss notification" onClick={onDismiss} className="px-1 text-zinc-400 hover:text-white">×</button>}
  </div>;
}
