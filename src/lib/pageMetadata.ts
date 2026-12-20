import { boardPositions } from "./adminModel";
import { collectionPath } from "./publicNavigation";
import { shelfTitle } from "./shelfTitle";
import catalog from "../../scripts/published.json";
import shelves from "../../scripts/shelves.json";

export const origin = "https://yahallo.me";
const cover = "grid-" + shelves[0].slug;

export function pageMetadata(path:string) {
  const url = origin + path;
  const page = (name:string,description:string,image=cover,data:Record<string,unknown>={}) => ({
    "@context":"https://schema.org","@type":"WebPage",url,name,description,
    image:origin+"/social/"+image+".jpg",...data
  });
  switch (path) {
    case "/collections": return page("Anime 3×3 collections · Yahallo",
      "Browse personal anime grids by genre, from comfort anime and romantic comedies to music and drama.",cover,
      {"@type":"CollectionPage",hasPart:shelves.map(s=>({"@type":"CollectionPage",name:s.title,url:origin+collectionPath(s.slug)}))});
    case "/history": return page("Anime 3×3 history · Yahallo","Compare the September 2026 anime grid with today’s all-time favorites.");
    case "/about": return page("About Yahallo · Anime archive","Meet the person behind Yahallo’s anime 3×3 collections and personal reviews.",cover,{"@type":"AboutPage"});
    case "/resume": return page("Lexuzh Herrera · Résumé","Lexuzh Herrera, data analyst in the Philippines with experience in Encord data annotation and administrative support.",cover,{"@type":"ProfilePage",mainEntity:{"@type":"Person",name:"Lexuzh Herrera"}});
  }
  const anime = catalog.find(a=>path==="/anime/"+a.slug);
  if (anime) return page(anime.title+" · Yahallo",(anime.synopsis || anime.editorNote || "Read about "+anime.title+" on Yahallo.").slice(0,180),anime.slug,{
    mainEntity:{"@type":"CreativeWork",name:anime.title,isPartOf:{"@type":"CollectionPage",url:origin+collectionPath(anime.collectionSlug)}}
  });
  const shelf = shelves.find(s=>path===collectionPath(s.slug));
  if (!shelf) return;
  const {slots,overflow}=boardPositions(catalog.filter(a=>a.collectionSlug===shelf.slug));
  const shows = [...slots,...overflow].filter(a=>a!=null);
  const examples = shows.slice(0,3).map(a=>a.title).join(" · ");
  return page(shelfTitle(shelf.slug,shelf.title),
    ([shelf.description,examples].filter(Boolean).join(" ") || shelf.title).slice(0,180),"grid-"+shelf.slug,{
      "@type":"CollectionPage",mainEntity:{"@type":"ItemList",numberOfItems:shows.length,
        itemListElement:shows.map((item,i)=>({"@type":"ListItem",position:i+1,name:item.title,url:origin+"/anime/"+item.slug}))}
    });
}
