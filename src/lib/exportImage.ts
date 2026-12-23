export async function exportImage() {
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
      // The compact grid may have selected a 240px thumbnail. Use the
      // original export resolution, retaining the displayed image offline.
      source.src = img.src;
      try {
        await source.decode();
      } catch {
        source.src = img.currentSrc;
        await source.decode();
      }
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
