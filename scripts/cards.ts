import sharp, { type OverlayOptions } from "sharp";

// Apps show link previews at 1.91:1 and crop anything taller.
const size = { width: 1200, height: 630 };
const paper = "#fffcf7";
const ink = "#252532";
const margin = 56;

type Art = { focalX: number; focalY: number };
type Tile = Art & { image: string };

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** Fill a box around the poster's focal point. */
async function crop(image: string, { focalX, focalY }: Art, width: number, height: number) {
  const source = sharp(image);
  const poster = await source.metadata();
  const scale = Math.min(poster.width / width, poster.height / height);
  const box = { width: Math.floor(width * scale), height: Math.floor(height * scale) };
  return source.extract({
    left: Math.round((poster.width - box.width) * focalX / 100),
    top: Math.round((poster.height - box.height) * focalY / 100),
    ...box,
  }).resize(width, height).toBuffer();
}

/** Set a title as large as its space allows. */
async function heading(title: string, width: number, height: number, largest: number) {
  for (let points = largest; ; points -= 4) {
    const text = `<span foreground="${ink}" letter_spacing="${Math.round(points * -40)}" line_height=".92">${escape(title)}</span>`;
    const { data, info } = await sharp({
      text: { text, width, rgba: true, dpi: 72, wrap: "word", font: "Fraunces 72pt SemiBold " + points, fontfile: "scripts/fonts/fraunces.ttf" },
    }).png().toBuffer({ resolveWithObject: true });
    if ((info.width <= width && info.height <= height) || points <= 28) return { data, height: info.height };
  }
}

async function card(title: string, panel: number, largest: number, art: OverlayOptions[]) {
  const text = await heading(title, panel - margin * 2, size.height - 250, largest);
  const logo = await sharp("public/yahallo.svg", { density: 144 }).resize({ width: 76 }).png().toBuffer();
  return sharp({ create: { ...size, channels: 3, background: paper } })
    .composite([
      { input: logo, left: margin, top: margin },
      { input: text.data, left: margin, top: size.height - margin - text.height },
      ...art,
    ])
    .jpeg({ quality: 86, mozjpeg: true });
}

/** A collection: its title beside every poster. */
export async function boardCard(title: string, tiles: Tile[]) {
  const panel = 430;
  const gap = 6;
  const columns = tiles.length === 8 ? 4 : Math.ceil(Math.sqrt(tiles.length));
  const rows = Math.ceil(tiles.length / columns);
  const edge = (total: number, count: number, i: number) => Math.round((total + gap) * i / count);
  const width = size.width - panel;
  const art = await Promise.all(tiles.map(async (tile, i) => {
    const left = edge(width, columns, i % columns);
    const top = edge(size.height, rows, Math.floor(i / columns));
    const right = edge(width, columns, i % columns + 1) - gap;
    const bottom = edge(size.height, rows, Math.floor(i / columns) + 1) - gap;
    return { input: await crop(tile.image, tile, right - left, bottom - top), left: panel + left, top };
  }));
  return card(title + "\n3×3", panel, 76, art);
}

/** A show: its title beside its poster. */
export async function showCard(image: string, title: string, focus: Art) {
  const width = 450;
  const art = await crop(image, focus, width, size.height);
  return card(title, size.width - width, 84, [{ input: art, left: size.width - width, top: 0 }]);
}
