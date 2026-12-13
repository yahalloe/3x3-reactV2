import {attachFeed} from "../lib/attachFeed";
import {useEffect,useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {getLocalArtwork,useContent} from "../content/ContentProvider";
import {boardPositions} from "../lib/adminModel";
import {SavedArtwork} from "../components/SavedArtwork";
import "../styles/folio.css";

import {preferredCover} from "../lib/covers";

const tabNames: Record<string,string> = {
  favorites: "Main", romcom: "Romcom", drama: "Drama", music: "Music"
};

export function Home(){
 const {settings,collections,getAnimeForCollection,loading}=useContent();
 const [params,setParams]=useSearchParams();
 const [list,setList]=useState(false);
 const shelves=collections.filter(c=>c.isPublished&&!c.deletedAt).sort((a,b)=>a.sortOrder-b.sortOrder);
 const current=shelves.find(c=>c.slug===(params.get("shelf")||"favorites"))||shelves[0];
 // Retain the actual image nodes, including each cover's loaded and fallback state.
 const [visited,setVisited]=useState<Set<string>>(()=>new Set());
 const active=current?.slug;
 useEffect(()=>{
   if(active) setVisited(previous=>previous.has(active)?previous:new Set(previous).add(active));
 },[active]);
 useEffect(()=>{document.title=settings.homeTitle+" · Anime archive"},[settings.homeTitle]);

 return <main className="folio">
   <nav aria-label="Switch collection">{shelves.map(c=>
     <button key={c.id} aria-pressed={current===c} onClick={()=>{setParams(c.slug==="favorites"?{}:{shelf:c.slug})}}>
       <span className="shelf-full">{c.title}</span>
       <span className="shelf-short">{tabNames[c.slug] ?? c.title.trim().split(/\s+/).slice(0,2).join(" ")}</span>
     </button>
   )}</nav>
   <div className="gallery">
   <header>
     <div>
       
       <h1>{current?.title ?? settings.homeTitle}</h1>
       
     </div>
     <div className="views" role="group" aria-label="Display mode">
       {[false,true].map(mode=><button key={String(mode)} aria-label={mode?"List":"Grid"} aria-pressed={mode===list} onClick={()=>setList(mode)}>
         <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
           {mode ? <path d="M2 4h3v3H2zm6 0h14v3H8zM2 11h3v3H2zm6 0h14v3H8zM2 18h3v3H2zm6 0h14v3H8z"/> :
             Array.from({length:9},(_,i)=><rect key={i} x={2+i%3*7} y={2+Math.floor(i/3)*7} width="5" height="5" rx="1"/>)}
         </svg>
       </button>)}
     </div>
   </header>
   {shelves.map(shelf=>{
     const selected=shelf.slug===active;
     if(!selected && !visited.has(shelf.slug)) return null;
     const {slots,overflow}=boardPositions(getAnimeForCollection(shelf.slug));
     const cards=[...slots,...overflow];
     const count=cards.filter(Boolean).length;
     return <section ref={attachFeed} key={shelf.slug} data-shelf={shelf.slug} hidden={!selected} aria-label={shelf.title} className={list?"rows":"tiles"}>
     {cards.map((a,i)=>a?
       <Link key={a.id} to={"/anime/"+a.slug} aria-label={a.title} data-show={a.slug} viewTransition>
         <SavedArtwork className="cover" sources={[preferredCover(a.slug,a.cardImageUrl),a.cardImageUrl,a.detailImageUrl,getLocalArtwork(a.slug)]} title={a.title} focalX={preferredCover(a.slug,a.cardImageUrl)?50:a.focalX} focalY={preferredCover(a.slug,a.cardImageUrl)?40:a.focalY} priority={i===0} transitionName={"art-"+a.slug}/>
         <small>{String(i+1).padStart(2,"0")}</small>
         <span className="feed-position">{cards.slice(0,i+1).filter(Boolean).length} / {count}</span>
         <strong>{a.title}</strong>
       </Link>:<div key={i} className={count?"empty vacant":"empty"}>{loading?"Loading…":"To be discovered"}</div>)}
   </section>
   })}
   </div>
 </main>
}
