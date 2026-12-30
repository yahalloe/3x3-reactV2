// AniList cover artwork for titles 154587 and 11061. Monogatari is Kitsu poster 3919, a larger copy of the same art.
export const covers: Record<string,string> = {
  frieren: "/anime/frieren-woodland.jpg",
  monogatari: "/anime/monogatari-poster.jpg",
  "hunter-x-hunter": "/anime/hunter-team.png"
};


const originals:Record<string,string>={
  frieren:"https://media.kitsu.app/anime/46474/poster_image/99d7df09d8cb9360b1e02825372ce612.jpg",
  monogatari:"/anime/monogatari.jpg",
  "hunter-x-hunter":"https://media.kitsu.app/anime/poster_images/6448/original.png"
};
export function preferredCover(slug:string,url:string,locked=false){
  return !locked && originals[slug]===url ? covers[slug] : undefined;
}
