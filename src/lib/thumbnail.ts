const kept = new Map<string | null, string>();

/** Keep the poster a visitor opens on screen until the larger size has loaded. */
export function keepThumbnail(image: HTMLImageElement | null | undefined) {
  if (image?.complete && image.naturalWidth) kept.set(image.getAttribute("src"), image.currentSrc);
}

export const thumbnail = (src: string | undefined) => src && kept.get(src);
