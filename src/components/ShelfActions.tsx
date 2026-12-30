import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Anime } from "../content/ContentProvider";
import { collectionPath } from "../lib/publicNavigation";
import { boardPoster, movePoster, showPoster } from "../lib/posterTransition";
import { keepThumbnail } from "../lib/thumbnail";
import { Icon } from "./ArchiveIcon";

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
  const [file, setFile] = useState<File>();
  const [message, setMessage] = useState("");
  const url =
    "https://yahallo.me" +
    (slug === "favorites" ? "/?shelf=favorites" : collectionPath(slug));
  const filename = "yahallo-" + slug + ".jpg";
  if (!slots.length) return null;
  return (
    <>
      {slots.length > 1 && (
        <button
          id="random"
          aria-label="Shuffle"
          onClick={() => {
            const pick = Math.floor(Math.random() * slots.length);
            // Open another show first, so its carousel can spin to the pick.
            const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
            const other = (pick + 1 + Math.floor(Math.random() * (slots.length - 1))) % slots.length;
            const { slug } = slots[still ? pick : other];
            const state = still ? undefined : { spin: slots[pick].slug };
            const cover = document.querySelector<HTMLElement>(boardPoster(slug));
            keepThumbnail(cover?.querySelector("img"));
            movePoster(cover, () => void navigate("/anime/" + slug, { state }), showPoster);
          }}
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
          setFile(undefined);
          try {
            const { exportImage } = await import("../lib/exportImage");
            const url = await exportImage();
            setImage(url);
            if (!matchMedia("(pointer: coarse)").matches || !navigator.canShare) return;
            const blob = await (await fetch(url)).blob();
            const picture = new File([blob], filename, { type: blob.type });
            if (navigator.canShare({ files: [picture] })) setFile(picture);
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
          {file && (
            <button
              id="share-image"
              className="main-action"
              onClick={async () => {
                try {
                  await navigator.share({ files: [file] });
                  setMessage("");
                } catch (error) {
                  // Closing the share menu is not a failure.
                  if ((error as Error).name !== "AbortError")
                    setMessage("Sharing isn’t available. You can still download the image.");
                }
              }}
            >
              Share image
            </button>
          )}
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
            <a id="download" className={file ? undefined : "main-action"} href={image} download={filename}>
              Download image
            </a>
          )}
        </div>
        <p role="status">{message}</p>
      </dialog>
    </>
  );
}
