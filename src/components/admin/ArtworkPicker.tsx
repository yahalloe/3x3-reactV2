import { preferredPortrait } from "../../lib/covers";
import { framing } from "../../lib/framing";
import { responsivePoster } from "../../lib/responsive";
import { useEffect, useRef, useState } from "react";
import { artworkGallery, type ArtworkChoice } from "../../lib/artworkGallery";
import { Field } from "./EditorControls";

export interface ArtworkDraft { cardImageUrl: string; detailImageUrl: string; artworkLocked?: boolean; focalX?: number; focalY?: number }

const statusText = {
  idle: "Search for official posters and banners of this show.",
  loading: "Finding artwork…",
  ready: "",
  partial: "One artwork service didn’t answer, so there may be more later.",
  error: "The artwork services didn’t answer. Try again, or use an image link below.",
};
const percent = (value: number) => Math.min(100, Math.max(0, Math.round(value)));

export function ArtworkPicker({ slug, title, value, onChange }: { slug: string; title: string; value: ArtworkDraft; onChange: (patch: Partial<ArtworkDraft>) => void }) {
  const [images, setImages] = useState<ArtworkChoice[]>([]);
  const [status, setStatus] = useState<keyof typeof statusText>("idle");
  const [attempt, setAttempt] = useState(0);
  const [dimensions, setDimensions] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!attempt || !slug || !title) return;
    const controller = new AbortController();
    void artworkGallery(slug, title, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setImages(result.images);
      setStatus(result.partial ? "partial" : "ready");
    }).catch(() => { if (!controller.signal.aborted) setStatus("error"); });
    return () => controller.abort();
  }, [slug, title, attempt]);

  const message = status === "ready" && !images.length ? "No matching artwork found. You can use an image link below." : statusText[status];
  return <>
    <section>
      <div className="artwork-heading">
        <div><h3 className="editor-label">Artwork</h3>{message && <p className="field-hint" role="status">{message}</p>}</div>
        <button type="button" className="editor-secondary-button" disabled={!slug || !title || status === "loading"} onClick={() => { setStatus("loading"); setImages([]); setAttempt((n) => n + 1); }}>{status === "error" ? "Try again" : "Browse artwork"}</button>
      </div>
      {!!images.length && <div className="artwork-choices">{images.map((image) => <button key={image.url} type="button" aria-pressed={value.cardImageUrl === image.url && Boolean(value.artworkLocked)} onClick={() => onChange({ cardImageUrl: image.url, detailImageUrl: image.url, artworkLocked: true, focalX: 50, focalY: 50 })}>
        <img src={image.url} alt={image.label} loading="lazy" onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setDimensions((previous) => ({ ...previous, [image.url]: `${naturalWidth} × ${naturalHeight}` }))} onError={() => setDimensions((previous) => ({ ...previous, [image.url]: "Unavailable" }))} />
        <span className="field-hint">{image.label}<br />{dimensions[image.url] ?? "Loading…"}</span>
      </button>)}</div>}
    </section>
    {value.cardImageUrl && <Framing slug={slug} title={title} value={value} onChange={onChange} />}
    <details className="import-panel" open={!value.cardImageUrl || undefined}>
      <summary>Use an image link</summary>
      <div className="grid gap-4 pt-2">
        <Field name="card-image" label="Card image link" value={value.cardImageUrl} required={false} onChange={(cardImageUrl) => onChange({ cardImageUrl, artworkLocked: true, detailImageUrl: value.detailImageUrl === value.cardImageUrl ? cardImageUrl : value.detailImageUrl })} />
        <Field label="Show page image link" value={value.detailImageUrl} required={false} onChange={(detailImageUrl) => onChange({ detailImageUrl, artworkLocked: true })} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(value.artworkLocked)} onChange={(event) => onChange({ artworkLocked: event.target.checked })} />
          Always use exactly these images, even if the site has a sharper copy</label>
      </div>
    </details>
  </>;
}

/** Drag the picture inside its card, like a cover photo. Both cards use the crop that visitors see. */
function Framing({ slug, title, value, onChange }: { slug: string; title: string; value: ArtworkDraft; onChange: (patch: Partial<ArtworkDraft>) => void }) {
  const { focalX: x, focalY: y } = framing({ slug, focalX: value.focalX, focalY: value.focalY });
  const card = responsivePoster(value.cardImageUrl)?.src ?? value.cardImageUrl;
  const detail = value.detailImageUrl || value.cardImageUrl;
  const page = preferredPortrait(slug, detail, value.artworkLocked) ?? detail;
  const drag = useRef<{ x: number; y: number; focalX: number; focalY: number; spareX: number; spareY: number } | null>(null);
  const move = (patch: Partial<ArtworkDraft>) => {
    const next = { focalX: x, focalY: y, artworkLocked: true, ...patch };
    // The site reads an exact center as "no framing chosen" and uses its own crop for some posters.
    if (next.focalX === 50 && next.focalY === 50 && framing({ slug }).focalY !== 50) next.focalY = 51;
    onChange(next);
  };
  const objectPosition = `${x}% ${y}%`;
  return <section>
    <h3 className="editor-label">Framing</h3>
    <p className="field-hint">Drag the picture to choose what stays in view.</p>
    <div className="framing">
      <figure>
        <img className="framing-wide" src={card} alt={`${title} card on a computer`} draggable={false} style={{ objectPosition }}
          onPointerDown={(event) => {
            const image = event.currentTarget;
            if (event.button || !image.naturalWidth) return;
            // How far the picture extends past its frame, in screen pixels.
            const scale = Math.max(image.clientWidth / image.naturalWidth, image.clientHeight / image.naturalHeight);
            drag.current = { x: event.clientX, y: event.clientY, focalX: x, focalY: y,
              spareX: image.naturalWidth * scale - image.clientWidth, spareY: image.naturalHeight * scale - image.clientHeight };
            image.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (!start) return;
            const shift = (from: number, moved: number, spare: number) => spare > 1 ? percent(from - moved / spare * 100) : from;
            const focalX = shift(start.focalX, event.clientX - start.x, start.spareX);
            const focalY = shift(start.focalY, event.clientY - start.y, start.spareY);
            if (focalX !== x || focalY !== y) move({ focalX, focalY });
          }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
        <figcaption className="field-hint">On a computer</figcaption>
      </figure>
      <figure>
        <img className="framing-tall" src={card} alt={`${title} card on a phone`} style={{ objectPosition }} />
        <figcaption className="field-hint">On a phone</figcaption>
      </figure>
      <figure>
        <img className="framing-tall" src={responsivePoster(page)?.src ?? page} alt={`${title} show page`} style={{ objectPosition: `${value.focalX ?? 50}% ${value.focalY ?? 50}%` }} />
        <figcaption className="field-hint">Show page</figcaption>
      </figure>
    </div>
    <div className="framing-controls">
      {([["Horizontal", "focalX", x], ["Vertical", "focalY", y]] as const).map(([label, field, current]) => <div key={field}>
        <span>{label} · {current}%</span>
        <button type="button" aria-label={`Decrease ${label.toLowerCase()} position`} className="editor-secondary-button" onClick={() => move({ [field]: percent(current - 5) })}>−</button>
        <button type="button" aria-label={`Increase ${label.toLowerCase()} position`} className="editor-secondary-button" onClick={() => move({ [field]: percent(current + 5) })}>+</button>
      </div>)}
      <button type="button" className="editor-text-button" onClick={() => onChange({ focalX: 50, focalY: 50 })}>Reset framing</button>
    </div>
  </section>;
}
