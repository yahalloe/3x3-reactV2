import { useEffect, useRef, useState } from "react";
import { artworkGallery, type ArtworkChoice } from "../../lib/artworkGallery";
import { preferredCover, preferredPortrait } from "../../lib/covers";
import type { AnimeForm } from "../../lib/editorPayloads";
import { framing } from "../../lib/framing";
import { responsivePoster } from "../../lib/responsive";
import { EditorIcon } from "./EditorIcon";
import { Field } from "./EditorControls";

type Change = (patch: Partial<AnimeForm>) => void;
const percent = (value: number) => Math.min(100, Math.max(0, Math.round(value)));
const nudges: Record<string, [x: number, y: number]> = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };

/** Drag the picture inside its card, like a cover photo. Every crop is the one visitors see. */
export function Framing({ form, published, onChange, onReplace, replacing }: {
  form: AnimeForm; published?: AnimeForm; onChange: Change; onReplace: () => void; replacing: boolean;
}) {
  const { slug, title } = form;
  const { focalX: x, focalY: y } = framing(form);
  const source = preferredCover(slug, form.cardImageUrl, form.artworkLocked) ?? form.cardImageUrl;
  const card = responsivePoster(source)?.src ?? source;
  const detail = form.detailImageUrl || form.cardImageUrl;
  const page = preferredPortrait(slug, detail, form.artworkLocked) ?? detail;
  const drag = useRef<{ x: number; y: number; focalX: number; focalY: number; spareX: number; spareY: number } | null>(null);
  const move = (focalX: number, focalY: number) => {
    if (focalX === x && focalY === y) return;
    // The site reads an exact center as "no framing chosen" and uses its own crop for some posters.
    if (focalX === 50 && focalY === 50 && framing({ slug }).focalY !== 50) focalY = 51;
    onChange({ focalX, focalY, artworkLocked: true });
  };
  const objectPosition = `${x}% ${y}%`;
  const custom = (form.focalX ?? 50) !== 50 || (form.focalY ?? 50) !== 50;
  return <section aria-label="Picture">
    <div className="frame" tabIndex={0} role="group" aria-label={`Framing, ${x}% across and ${y}% down. Drag, or use the arrow keys.`}
      onKeyDown={event => {
        const nudge = nudges[event.key];
        if (!nudge || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        event.stopPropagation();
        move(percent(x + nudge[0]), percent(y + nudge[1]));
      }}
      onPointerDown={event => {
        const image = event.currentTarget.querySelector("img")!;
        if (event.button || !image.naturalWidth) return;
        // How far the picture extends past its frame, in screen pixels.
        const scale = Math.max(image.clientWidth / image.naturalWidth, image.clientHeight / image.naturalHeight);
        drag.current = { x: event.clientX, y: event.clientY, focalX: x, focalY: y,
          spareX: image.naturalWidth * scale - image.clientWidth, spareY: image.naturalHeight * scale - image.clientHeight };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (!start) return;
        const shift = (from: number, moved: number, spare: number) => spare > 1 ? percent(from - moved / spare * 100) : from;
        move(shift(start.focalX, event.clientX - start.x, start.spareX), shift(start.focalY, event.clientY - start.y, start.spareY));
      }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <img src={card} alt={`${title} card on a computer`} draggable={false} style={{ objectPosition }} />
      <b aria-hidden="true"><EditorIcon name="move" />Drag to frame</b>
    </div>
    <div className="crops">
      <figure><img src={card} alt={`${title} card on a phone`} style={{ objectPosition }} /><figcaption>Phone</figcaption></figure>
      <figure><img src={responsivePoster(page)?.src ?? page} alt={`${title} show page`} style={{ objectPosition: `${form.focalX ?? 50}% ${form.focalY ?? 50}%` }} /><figcaption>Show page</figcaption></figure>
      <div>
        <button type="button" className="editor-secondary-button" aria-expanded={replacing} onClick={onReplace}><EditorIcon name="picture" />{replacing ? "Keep this picture" : "Change picture"}</button>
        {custom && <button type="button" className="editor-text-button" onClick={() => onChange({ focalX: 50, focalY: 50,
          // Framing also protects the picture. Without it, the picture goes back to how it was.
          ...(published && published.cardImageUrl === form.cardImageUrl && { artworkLocked: published.artworkLocked }) })}>Reset framing</button>}
      </div>
    </div>
  </section>;
}

const statusText = {
  idle: "",
  loading: "Finding artwork…",
  ready: "",
  partial: "One artwork service didn’t answer, so there may be more later.",
  error: "The artwork services didn’t answer. Try again, or use an image link below.",
};

/** Official posters and banners of a show, looked up as soon as it opens. */
export function ArtworkChooser({ form, onChange }: { form: AnimeForm; onChange: Change }) {
  const { slug, title } = form;
  const [images, setImages] = useState<ArtworkChoice[]>([]);
  const named = !!slug && !!title.trim();
  const [status, setStatus] = useState<keyof typeof statusText>(named ? "loading" : "idle");
  const [attempt, setAttempt] = useState(0);
  const [dimensions, setDimensions] = useState<Record<string, string>>({});
  // Typing a title should not start a search for every letter, so the search keeps the one it opened with.
  const asked = useRef({ slug, title });
  useEffect(() => {
    if (!asked.current.slug || !asked.current.title.trim()) return;
    const controller = new AbortController();
    void artworkGallery(asked.current.slug, asked.current.title, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setImages(result.images);
      setStatus(result.partial ? "partial" : "ready");
    }).catch(() => { if (!controller.signal.aborted) setStatus("error"); });
    return () => controller.abort();
  }, [attempt]);
  const search = () => { asked.current = { slug, title }; setStatus("loading"); setImages([]); setAttempt(n => n + 1); };
  const measured = (url: string, text: string) => setDimensions(previous => ({ ...previous, [url]: text }));
  const again = named && (status === "idle" || status === "error" || (status === "ready" && !images.length));
  const message = !named ? "Add a title to find artwork, or use an image link."
    : status === "ready" && !images.length ? "No matching artwork found. You can use an image link below." : statusText[status];

  return <section className="chooser" aria-label="Artwork">
    {(message || again) && <p className="field-hint" role="status">{message} {again &&
      <button type="button" className="editor-text-button" onClick={search}>{status === "idle" ? "Find artwork" : "Try again"}</button>}</p>}
    {!!images.length && <div className="chooser-grid">{images.map(image => <button key={image.url} type="button"
      aria-pressed={form.cardImageUrl === image.url && !!form.artworkLocked}
      onClick={() => onChange({ cardImageUrl: image.url, detailImageUrl: image.url, artworkLocked: true, focalX: 50, focalY: 50 })}>
      <img src={image.url} alt={image.label} loading="lazy" onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => measured(image.url, `${naturalWidth} × ${naturalHeight}`)}
        onError={() => measured(image.url, "Unavailable")} />
      <span className="field-hint">{image.label}<br />{dimensions[image.url] ?? "Loading…"}</span>
    </button>)}</div>}
    <details className="fold" open={!form.cardImageUrl || undefined}>
      <summary>Use an image link</summary>
      <div className="stack">
        <Field name="card-image" label="Card image link" value={form.cardImageUrl} required={false}
          onChange={cardImageUrl => onChange({ cardImageUrl, artworkLocked: true, detailImageUrl: form.detailImageUrl === form.cardImageUrl ? cardImageUrl : form.detailImageUrl })} />
        <Field label="Show page image link" value={form.detailImageUrl} required={false} onChange={detailImageUrl => onChange({ detailImageUrl, artworkLocked: true })} />
        <label className="check"><input type="checkbox" checked={!!form.artworkLocked} onChange={event => onChange({ artworkLocked: event.target.checked })} />
          Always use exactly these images, even if the site has a sharper copy</label>
      </div>
    </details>
  </section>;
}
