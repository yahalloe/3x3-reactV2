import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Anime } from "../content/ContentProvider";
import { collectionPath } from "../lib/publicNavigation";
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
            const { exportImage } = await import("../lib/exportImage");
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
