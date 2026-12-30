// Frame faces in posters that still use the default crop, in percent from the top.
const faces: Record<string, number> = {
  hyouka: 60,
  edgerunner: 42,
  frieren: 50,
  monogatari: 8,
  suzumiya: 17,
  "made-in-abyss": 41,
  "hunter-x-hunter": 22,
  "86-eighty-six": 28,
  oregairu: 0,
  chuunibyou: 6,
  saekano: 12,
  "tamako-love-story": 20,
  nisekoi: 12,
  "golden-time": 0,
  "mal-49233": 16,
  "mal-61316": 84,
  "mal-32281": 66,
};

/** Where to crop a poster on a board. A crop saved in Studio wins. */
export function framing(item: { slug: string; focalX?: number; focalY?: number }) {
  const { focalX = 50, focalY = 50 } = item;
  return { focalX, focalY: focalX === 50 && focalY === 50 ? faces[item.slug] ?? 50 : focalY };
}
