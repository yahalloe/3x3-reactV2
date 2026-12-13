import {attachFeed} from "../lib/attachFeed";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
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
 const shelves=collections.filter(c=>c.isPublished&&!c.deletedAt).sort((a,b)=>a.sortOrder-b.sortOrder);
 const current=shelves.find(c=>c.slug===(params.get("shelf")||"favorites"))||shelves[0];
 // Retain the actual image nodes, including each cover's loaded and fallback state.
 const [visited,setVisited]=useState<Set<string>>(()=>new Set());
 const active=current?.slug;
 const rail=useRef<HTMLDivElement>(null);
 const [mobile,setMobile]=useState(()=>matchMedia("(max-width:700px)").matches);
 const selectedIndex=shelves.indexOf(current);
 useLayoutEffect(()=>{
   const query=matchMedia("(max-width:700px)");
   const update=()=>setMobile(query.matches);
   query.addEventListener("change",update);
   return ()=>query.removeEventListener("change",update);
 },[]);
 useLayoutEffect(()=>{
   const el=rail.current;
   if(!mobile || !el || selectedIndex<0)return;
   const align=()=>{el.scrollLeft=selectedIndex*el.clientWidth};
   align();
   let width=el.clientWidth;
   const observer=new ResizeObserver(()=>{
     if(width!==el.clientWidth){width=el.clientWidth;align()}
   });
   observer.observe(el);
   el.closest("main")?.querySelector("nav button[aria-pressed=true]")?.scrollIntoView({block:"nearest",inline:"nearest"});
   return ()=>observer.disconnect();
 },[mobile,selectedIndex]);
 useEffect(()=>{
   const el=rail.current;
   if(!mobile || !el)return;
   let timer=0;
   function sync(){
     if(!el?.clientWidth)return;
     const page=el.scrollLeft/el.clientWidth;
     const shelf=shelves[Math.round(page)];
     if(!shelf || shelf.slug===active || Math.abs(page-Math.round(page))>.01)return;
     setParams(shelf.slug==="favorites"?{}:{shelf:shelf.slug},{replace:true,preventScrollReset:true});
   }
   const delay=()=>{clearTimeout(timer);timer=window.setTimeout(sync,130)};
   const event="onscrollend" in el?"scrollend":"scroll";
   const handler=event==="scrollend"?sync:delay;
   el.addEventListener(event,handler);
   return ()=>{clearTimeout(timer);el.removeEventListener(event,handler)};
 },[mobile,shelves,active,setParams]);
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
   </header>
   <div className="shelf-rail" ref={rail}>
   {shelves.map(shelf=>{
     const selected=shelf.slug===active;
     if(!mobile && !selected && !visited.has(shelf.slug)) return null;
     const {slots,overflow}=boardPositions(getAnimeForCollection(shelf.slug));
     const cards=[...slots,...overflow];
     const count=cards.filter(Boolean).length;
     return <section ref={attachFeed} key={shelf.slug} data-shelf={shelf.slug} hidden={!mobile && !selected} aria-hidden={!selected} aria-label={shelf.title} className="tiles">
     {cards.map((a,i)=>a?
       <Link key={a.id} tabIndex={selected?undefined:-1} to={"/anime/"+a.slug} aria-label={a.title} data-show={a.slug} viewTransition>
         <SavedArtwork className="cover" sources={[preferredCover(a.slug,a.cardImageUrl),a.cardImageUrl,a.detailImageUrl,getLocalArtwork(a.slug)]} title={a.title} focalX={preferredCover(a.slug,a.cardImageUrl)?50:a.focalX} focalY={preferredCover(a.slug,a.cardImageUrl)?40:a.focalY} priority={selected && i===0} lazy={!selected} transitionName={selected?"art-"+a.slug:undefined}/>
         <small>{String(i+1).padStart(2,"0")}</small>
         <span className="feed-position">{cards.slice(0,i+1).filter(Boolean).length} / {count}</span>
         <strong>{a.title}</strong>
       </Link>:<div key={i} className={count?"empty vacant":"empty"}>{loading?"Loading…":"To be discovered"}</div>)}
   </section>
   })}
   </div>
   </div>
 </main>
}
