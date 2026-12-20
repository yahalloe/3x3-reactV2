export function shelfTitle(slug:string, title:string) {
  if (slug === "favorites") return "My best anime 3×3 · Yahallo’s all-time favorites";
  return title + " · Anime 3×3 · Yahallo";
}
