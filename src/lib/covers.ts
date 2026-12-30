// Larger artwork than the providers' posters. Frieren is cropped from Kitsu banner 46474, Monogatari is
// Kitsu poster 3919, and Hunter x Hunter is cropped from hunterhunter.avif.
export const covers: Record<string,string> = {
  frieren: "/anime/frieren-wall.jpg",
  monogatari: "/anime/monogatari-poster.jpg",
  "hunter-x-hunter": "/anime/hunter-map.jpg"
};
// Wide artwork needs its own portrait crop to stay sharp on the show page.
const portraits: Record<string,string> = {
  frieren: "/anime/frieren-wall-tall.jpg",
  "hunter-x-hunter": "/anime/hunter-map-tall.jpg"
};

// The artwork each cover replaces: the provider's poster, and earlier covers that Studio may have saved.
const originals:Record<string,string[]>={
  frieren:["https://media.kitsu.app/anime/46474/poster_image/99d7df09d8cb9360b1e02825372ce612.jpg","/anime/frieren-woodland.jpg"],
  monogatari:["/anime/monogatari.jpg","/anime/monogatari-sky.jpg"],
  "hunter-x-hunter":["https://media.kitsu.app/anime/poster_images/6448/original.png","/anime/hunter-team.png"]
};
export function preferredCover(slug:string,url:string,locked=false){
  return !locked && originals[slug]?.includes(url) ? covers[slug] : undefined;
}
export function preferredPortrait(slug:string,url:string,locked=false){
  // Studio saves the cover path itself, so recognize that too.
  const cover = preferredCover(slug,url,locked) ?? (covers[slug]===url ? url : undefined);
  return cover && (portraits[slug] ?? cover);
}
