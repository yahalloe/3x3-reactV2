import sharp from "sharp";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

export async function prepareVariants(sources) {
  for (const item of Object.values(sources)) {
    const images = await Promise.all(item.widths.map(width =>
      readFile("public"+item.base+"-"+width+".webp")));
    const tiny = await sharp(images[0]).resize(12,16,{fit:"fill"}).blur(1).webp({quality:25}).toBuffer();
    item.blur = "data:image/webp;base64," + tiny.toString("base64");
    const versions = await Promise.all(images.map(file => sharp(file).avif({quality:49,effort:4}).toBuffer()));
    item.avif = item.base + "-" + createHash("sha256").update(Buffer.concat(versions)).digest("hex").slice(0,8);
    await Promise.all(versions.map((image,i) => writeFile("public"+item.avif+"-"+item.widths[i]+".avif",image)));
  }
}
