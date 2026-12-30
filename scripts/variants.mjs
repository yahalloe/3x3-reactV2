import sharp from "sharp";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";

export const posterWidths = [240, 360, 480, 640, 800];
// Included in filenames, which are cached forever. Bump it when changing the settings below.
const recipe = "2";

/**
 * Encode every size from the source itself, never from another compressed size.
 * `keep` retains an existing full-size WebP byte for byte when it is the best source available.
 */
export async function createPoster(slug, data, { keep = false } = {}) {
  const { data: pixels, info } = await sharp(data).rotate().toColourspace("srgb").raw()
    .toBuffer({ resolveWithObject: true });
  const source = () => sharp(pixels, { raw: { width: info.width, height: info.height, channels: info.channels } });
  const largest = Math.min(info.width, posterWidths.at(-1));
  // A step just below the full size would cost storage without saving a useful number of bytes.
  const widths = [...posterWidths.filter(width => width < largest * 0.9), largest];
  const base = "/anime/responsive/" + slug + "-" + createHash("sha256").update(recipe).update(data).digest("hex").slice(0, 8);

  const images = await Promise.all(widths.map(async width => {
    // Scaling down softens line art, so restore the edges at the new size.
    const image = width < info.width ? source().resize({ width }).sharpen({ sigma: 0.5, m1: 0.5, m2: 1 }) : source();
    const { data: scaled, info: size } = await image.raw().toBuffer({ resolveWithObject: true });
    const encode = () => sharp(scaled, { raw: { width: size.width, height: size.height, channels: size.channels } });
    const [webp, avif] = await Promise.all([
      keep && width === info.width ? data : encode().webp({ quality: 82, effort: 5 }).toBuffer(),
      encode().avif({ quality: 60, effort: 4 }).toBuffer(),
    ]);
    return { webp, avif, height: size.height };
  }));
  const tiny = await source().resize(12, 16, { fit: "fill" }).blur(1).webp({ quality: 25 }).toBuffer();
  const avif = base + "-" + createHash("sha256").update(Buffer.concat(images.map(image => image.avif))).digest("hex").slice(0, 8);
  await Promise.all(widths.flatMap((width, i) => [
    writeFile("public" + base + "-" + width + ".webp", images[i].webp),
    writeFile("public" + avif + "-" + width + ".avif", images[i].avif),
  ]));
  return { base, widths, blur: "data:image/webp;base64," + tiny.toString("base64"), avif, height: images.at(-1).height };
}
