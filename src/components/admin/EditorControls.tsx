import { useEffect, useState, type ReactNode } from "react";
import { hapticTick } from "../../lib/haptics";
import { responsivePoster } from "../../lib/responsive";
import { positionIsAvailable } from "../../lib/adminModel";

export function Cover({ src, title, className = "" }: { src?: string | null; title: string; className?: string }) {
  return <img loading="lazy" draggable={false} src={responsivePoster(src??undefined)?.src || src || "/anime/question.webp"} alt={title} className={`bg-zinc-800 object-cover ${className}`} onError={(event) => {
    if (event.currentTarget.getAttribute("src") !== "/anime/question.webp") event.currentTarget.src = "/anime/question.webp";
  }} />;
}

export function Field({ label, value, onChange, type = "text", required = true, autoComplete, name, hint }: {
  label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; autoComplete?: string;
  name?: string; hint?: ReactNode;
}) {
  return <label className="editor-label">{label}<input className="admin-input" name={name} type={type} value={value} required={required} autoComplete={autoComplete} onChange={(event) => onChange(event.target.value)} />
    {hint && <span className="field-hint">{hint}</span>}</label>;
}

/** Grows with its text. The wrapper repeats the text invisibly to set the height. */
export function TextArea({ label, value, onChange, rows = 3, placeholder, name }: { label: string; value: string; onChange: (value: string) => void; rows?: number; placeholder?: string; name?: string }) {
  return <label className="editor-label">{label}<span className="grow-text" data-text={value}>
    <textarea name={name} placeholder={placeholder} className="admin-input" rows={rows} value={value} onChange={(event) => onChange(event.target.value)} />
  </span></label>;
}

/** Text that is edited where it stands. What you type stays exactly as typed until you leave it. */
export function InlineText({ label, value, onChange, name, className = "", placeholder = label, lines = false, readOnly = false }: {
  label: string; value: string; onChange: (value: string) => void; name?: string; className?: string; placeholder?: string;
  /** Allow line breaks. Without them, Enter finishes the edit. */
  lines?: boolean; readOnly?: boolean;
}) {
  const [typing, setTyping] = useState<string | null>(null);
  const text = typing ?? value;
  return <span className={"inline-text " + className} data-text={text || placeholder}>
    <textarea rows={1} name={name} aria-label={label} placeholder={placeholder} spellCheck={typing !== null} readOnly={readOnly} value={text}
      onFocus={() => setTyping(value)} onBlur={() => setTyping(null)}
      onChange={event => {
        const next = lines ? event.target.value : event.target.value.replace(/\n+/g, " ");
        setTyping(next);
        onChange(next);
      }}
      onKeyDown={event => {
        if (event.key === "Escape" || (event.key === "Enter" && !lines && !event.nativeEvent.isComposing)) {
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.blur();
        }
      }} />
  </span>;
}

const locations = ["Top left", "Top center", "Top right", "Middle left", "Center", "Middle right", "Bottom left", "Bottom center", "Bottom right"];

/** Pick a free square, such as a collection's place in the menu. */
export function PositionPicker({ items, currentId, value, onChange, cover, title }: {
  items: { id: string; sortOrder: number; title: string; image: string }[]; title: string;
  cover?: string; currentId: string; value: number; onChange: (position: number) => void;
}) {
  return <fieldset className="position-picker"><legend className="editor-label">{title}</legend>
    <div>{locations.map((location, index) => {
      const occupant = items.find((item) => item.sortOrder === index && item.id !== currentId);
      const chosen = value === index && positionIsAvailable(items, index, currentId);
      return <button type="button" key={location} disabled={!!occupant} aria-pressed={chosen}
        aria-label={location + (occupant ? `, taken by ${occupant.title}` : chosen ? ", selected" : ", free")}
        onClick={() => { hapticTick(); onChange(index); }}>
        {occupant ? <><Cover src={occupant.image} title="" /><span>{occupant.title}</span></>
          : <>{chosen && cover && <Cover src={cover} title="" />}<b aria-hidden="true">{chosen ? "✓" : "+"}</b></>}
      </button>;
    })}</div>
  </fieldset>;
}

export interface Notice { kind: "saving" | "success" | "error"; message: string; action?: { label: string; run: () => void } }
export function Toast({ notice, onDismiss }: { notice: Notice | null; onDismiss: () => void }) {
  useEffect(() => {
    if (notice?.kind !== "success") return;
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);
  if (!notice) return null;
  return <div className="toast" data-kind={notice.kind} role={notice.kind === "error" ? "alert" : "status"}>
    {notice.kind === "saving" && <span aria-hidden="true" className="ring" />}
    <p>{notice.message}</p>
    {notice.action && <button type="button" className="toast-action" onClick={notice.action.run}>{notice.action.label}</button>}
    {notice.kind !== "saving" && <button type="button" aria-label="Dismiss" onClick={onDismiss}>×</button>}
  </div>;
}
