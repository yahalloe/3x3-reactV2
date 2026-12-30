let kept: { src: string | null; url: string } | undefined;

/** Keep the poster a visitor opens on screen until the larger size has loaded. */
export function keepThumbnail(image: HTMLImageElement | null | undefined) {
  if (image?.complete && image.naturalWidth) kept = { src: image.getAttribute("src"), url: image.currentSrc };
}

export const thumbnail = (src: string | undefined) => src && kept?.src === src ? kept.url : undefined;
