import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Anime } from "../content/ContentProvider";
import { collectionPath } from "../lib/publicNavigation";
import { Icon } from "./ArchiveIcon";

async function exportImage() {
  const images = Array.from(
    document.querySelectorAll<HTMLImageElement>("#collection .grid img"),
  );
  if (!images.length) throw Error("Missing artwork");
  const canvas = document.createElement("canvas");
  const count = images.length;
  const cols = count === 8 ? 4 : Math.ceil(Math.sqrt(count));
  const width = 1200 / cols,
    height = count === 8 ? 450 : count === 1 ? 1500 : width;
  canvas.width = 1200;
  canvas.height = Math.ceil(count / cols) * height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = getComputedStyle(
    document.querySelector(".archive")!,
  ).backgroundColor;
  ctx.fillRect(0, 0, 1200, canvas.height);
  await Promise.all(
    images.map(async (img, i) => {
      img.loading = "eager";
      await img.decode();
      // srcset can density-correct naturalWidth. Draw from a standalone
      // source so the crop and canvas use the same decoded pixel dimensions.
      const source = new Image();
      source.src = img.currentSrc || img.src;
      await source.decode();
      const w = source.naturalWidth,
        h = source.naturalHeight;
      const scale = Math.max((width - 8) / w, (height - 8) / h);
      const cw = (width - 8) / scale,
        ch = (height - 8) / scale;
      const [x, y] = getComputedStyle(img)
        .objectPosition.split(" ")
        .map((n) => parseFloat(n) / 100);
      ctx.drawImage(
        source,
        (w - cw) * x,
        (h - ch) * y,
        cw,
        ch,
        (i % cols) * width + 4,
        Math.floor(i / cols) * height + 4,
        width - 8,
        height - 8,
      );
    }),
  );
  return canvas.toDataURL("image/jpeg", 0.93);
}
export function ShelfActions({
  slug,
  slots,
  title,
}: {
  slug: string;
  slots: Anime[];
  title: string;
}) {
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState("");
  const [message, setMessage] = useState("");
  const url =
    "https://yahallo.me" +
    (slug === "favorites" ? "/?shelf=favorites" : collectionPath(slug));
  if (!slots.length) return null;
  return (
    <>
      {slots.length > 1 && (
        <button
          id="random"
          aria-label="Shuffle"
          onClick={() =>
            navigate(
              "/anime/" + slots[Math.floor(Math.random() * slots.length)].slug,
            )
          }
        >
          <Icon name="shuffle" />
          <span>Shuffle</span>
        </button>
      )}
      <button
        id="open-share"
        aria-label="Share"
        onClick={async () => {
          dialog.current?.showModal();
          setMessage("");
          setImage("");
          try {
            setImage(await exportImage());
          } catch {
            setMessage("Image unavailable. You can still share the link.");
          }
        }}
      >
        <Icon name="share" />
        <span>Share</span>
      </button>
      <dialog ref={dialog} aria-labelledby="share-heading">
        <form method="dialog">
          <button aria-label="Close">
            <Icon name="close" />
          </button>
        </form>
        <h2 id="share-heading">Share {title}</h2>
        {image && <img id="preview" alt={title} src={image} />}
        <input
          ref={input}
          aria-label="Collection URL"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <div className="actions">
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setMessage("Link copied.");
              } catch {
                input.current?.select();
                setMessage("Copy the selected link.");
              }
            }}
          >
            Copy link
          </button>
          {image && (
            <a id="download" href={image} download={"yahallo-" + slug + ".jpg"}>
              Download image
            </a>
          )}
        </div>
        <p role="status">{message}</p>
      </dialog>
    </>
  );
}
