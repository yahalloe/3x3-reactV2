import { Footer } from "../components/Footer";
import {rememberPosition, savedPosition} from "../lib/archivePosition";
import {attachFeed, feedPositions} from "../lib/attachFeed";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {getLocalArtwork,useContent} from "../content/ContentProvider";
import {boardPositions} from "../lib/adminModel";
import {SavedArtwork} from "../components/SavedArtwork";
import "../styles/folio.css";

import {preferredCover} from "../lib/covers";

const originalTabs:Record<string,string>={
  "All-time favorites":"Main", "The romcom shelf":"Romcom",
  "The drama shelf":"Drama", "The music shelf":"Music"
};

function SwipeHint() {
  const key = "archive.swipeHintSeen";
  const [visible] = useState(() => {
    try { return !localStorage.getItem(key); }
    catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem(key, "1"); }
    catch { /* Storage may be blocked. */ }
  }, []);
  return visible ? <p className="swipe-hint">Swipe ↑ for shows · ↔ for shelves</p> : null;
}

export function Home(){
 const {settings,collections,getAnimeForCollection,loading}=useContent();
 const [params,setParams]=useSearchParams();
 const shelves=collections.filter(c=>c.isPublished&&!c.deletedAt).sort((a,b)=>a.sortOrder-b.sortOrder);
 const current=shelves.find(c=>c.slug===(params.get("shelf")||"favorites"))||shelves[0];
 // Retain the actual image nodes, including each cover's loaded and fallback state.
 const [visited,setVisited]=useState<Set<string>>(()=>new Set());
 const active=current?.slug;
 const tabs=useRef<HTMLElement>(null);
 const rail=useRef<HTMLDivElement>(null);
 const [mobile,setMobile]=useState(()=>matchMedia("(max-width:700px)").matches);
 const selectedIndex=shelves.indexOf(current);
 useLayoutEffect(() => {
   if (!active || loading) return;
   const saved = savedPosition();
   const sameShelf = saved?.shelf === active;
   const cover = feedPositions.get(active);
   if (mobile) {
     rememberPosition(active, { cover, top: undefined });
     return;
   }

   const grid = rail.current?.querySelector<HTMLElement>('section[aria-hidden="false"]');
   const card = cover && Array.from(grid?.querySelectorAll<HTMLElement>("[data-show]") ?? [])
     .find(item => item.dataset.show === cover);
   const top = sameShelf ? saved.top : undefined;
   if (top !== undefined) window.scrollTo({ top, behavior: "instant" });
   else if (card) card.scrollIntoView({ block: "center", behavior: "instant" });

   let timer = 0;
   let latest = window.scrollY;
   const save = () => rememberPosition(active, { top: latest, cover });
   const onScroll = () => {
     latest = window.scrollY;
     clearTimeout(timer);
     timer = window.setTimeout(save, 120);
   };
   save();
   window.addEventListener("scroll", onScroll, { passive: true });
   window.addEventListener("pagehide", save);
   return () => {
     clearTimeout(timer);
     save();
     window.removeEventListener("scroll", onScroll);
     window.removeEventListener("pagehide", save);
   };
 }, [active, loading, mobile]);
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
   const nav=tabs.current!;
   const buttons=Array.from(nav.querySelectorAll("button"));
   let centers:number[]=[];
   const follow=()=>{
     if(!el.clientWidth || !centers.length)return;
     const page=Math.min(centers.length-1,Math.max(0,el.scrollLeft/el.clientWidth));
     const i=Math.floor(page);
     const center=centers[i]+((centers[i+1]??centers[i])-centers[i])*(page-i);
     nav.style.setProperty("--indicator",center+"px");
     nav.scrollLeft=Math.max(0,center-nav.clientWidth/2);
     buttons.forEach((button,index)=>{
       const weight=Math.max(0,1-Math.abs(page-index));
       button.style.setProperty("--strength",String(.68+.32*weight));
     });
   };
   const measure=()=>{
     centers=buttons.map(button=>button.offsetLeft+button.offsetWidth/2);
     follow();
   };
   const sizes=new ResizeObserver(measure);
   buttons.forEach(button=>sizes.observe(button));
   sizes.observe(nav);
   measure();
   el.addEventListener("scroll",follow,{passive:true});
   return ()=>{
     observer.disconnect();
     sizes.disconnect();
     el.removeEventListener("scroll",follow);
   };
 },[mobile,selectedIndex,collections]);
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
 useEffect(()=>{
   const name = current && current.slug !== "favorites" ? current.title : settings.homeTitle;
   document.title=name+" · Anime archive";
 },[current,settings.homeTitle]);

 return <><main className="folio">
   <nav ref={tabs} aria-label="Switch collection">{shelves.map(c=>
     <button key={c.id} aria-pressed={current===c} onClick={()=>{setParams(c.slug==="favorites"?{}:{shelf:c.slug})}}>
       <span className="shelf-full">{c.title}</span>
       <span className="shelf-short">{originalTabs[c.title] ?? c.title}</span>
     </button>
   )}</nav>
   <div className="gallery">
   <div className="shelf-rail" ref={rail}>
   {shelves.map(shelf=>{
     const selected=shelf.slug===active;
     if(!mobile && !selected && !visited.has(shelf.slug)) return null;
     const {slots,overflow}=boardPositions(getAnimeForCollection(shelf.slug));
     const cards=[...slots,...overflow];
     const count=cards.filter(Boolean).length;
     return <section ref={attachFeed} key={shelf.slug} data-shelf={shelf.slug} hidden={!mobile && !selected} aria-hidden={!selected} aria-label={shelf.title} className="tiles">
     <header className="shelf-intro">
       <div>
         <h1>{shelf.slug==="favorites" ? settings.homeTitle : shelf.title}</h1>
         {shelf.description && <p>{shelf.description}</p>}
         {mobile && selected && !loading && count > 0 && <SwipeHint/>}
       </div>
     </header>
     {cards.map((a,i)=>a?
       <Link key={a.id} tabIndex={selected?undefined:-1} to={"/anime/"+a.slug} aria-label={a.title} data-show={a.slug} viewTransition>
         <SavedArtwork className="cover" sources={[preferredCover(a.slug,a.cardImageUrl,a.artworkLocked),a.cardImageUrl,a.detailImageUrl,getLocalArtwork(a.slug)]} title={a.title} focalX={a.focalX} focalY={a.focalY} priority={selected && i===0} lazy={!selected || i > 2} transitionName={selected?"art-"+a.slug:undefined}/>
         <small>{String(i+1).padStart(2,"0")}</small>
         <span className="feed-position">{cards.slice(0,i+1).filter(Boolean).length} / {count}</span>
         <strong>{a.title}</strong>
       </Link> : (
         <div key={i} className={count ? "empty vacant" : "empty"}>
           {loading ? "Loading…" : count
             ? <span aria-hidden="true">{String(i+1).padStart(2,"0")}</span>
             : "To be discovered"}
         </div>
       ))}
   </section>
   })}
   </div>
   </div>
 </main><Footer /></>
}
