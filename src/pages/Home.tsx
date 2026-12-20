import { shelfTitle } from "../lib/shelfTitle";
import { useEnhanced } from "../lib/useEnhanced";
import { collectionPath } from "../lib/publicNavigation";
import { NotFound } from "./NotFound";
import { Footer } from "../components/Footer";
import {rememberPosition, savedPosition} from "../lib/archivePosition";
import {attachFeed, feedPositions} from "../lib/attachFeed";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {Link,useLocation,useNavigate} from "react-router-dom";
import {useContent} from "../content/ContentProvider";
import {boardPositions} from "../lib/adminModel";
import {FeedCover} from "../components/FeedCover";
import {ShelfActions} from "../components/ShelfActions";
import "../styles/folio.css";

const originalTabs:Record<string,string>={
  "All-time favorites":"Favorites", "The romcom shelf":"Romcom",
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
 const homeTitle = /^yahalloe?['’]s 3[x×]3$/i.test(settings.homeTitle) ? "Yahallo’s 3×3" : settings.homeTitle;
 const {pathname,search}=useLocation();
 const navigate=useNavigate();
 const enhanced=useEnhanced();
 const requested = pathname === "/" ? new URLSearchParams(search).get("shelf") || "favorites" : pathname.split("/").pop();

 const shelves=collections.filter(c=>c.isPublished&&!c.deletedAt).sort((a,b)=>a.sortOrder-b.sortOrder);
 const current=shelves.find(c=>c.slug===requested) ?? (pathname==="/"?shelves[0]:undefined);
 const active=current?.slug;
 const tabs=useRef<HTMLElement>(null);
 const rail=useRef<HTMLDivElement>(null);
 const [narrow,setMobile]=useState(()=>typeof window!=="undefined" && matchMedia("(max-width:700px)").matches);
 const mobile=enhanced && narrow;
 const [compact,setCompact]=useState(()=>{
   if (import.meta.env.SSR) return false;
   try { return localStorage.getItem("archive.layout")==="grid"; } catch { return false; }
 });
 const grid=mobile && compact;
 const immersive=mobile && !grid;
 function switchLayout(){
   setCompact(!compact);
   try { localStorage.setItem("archive.layout", compact?"feed":"grid"); } catch { /* Optional preference. */ }
   window.scrollTo({top:0,behavior:"instant"});
 }
 const selectedIndex=current ? shelves.indexOf(current) : -1;
 useLayoutEffect(() => {
   if (!enhanced || !active || loading) return;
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
 }, [active, loading, mobile, enhanced]);
 useLayoutEffect(()=>{
   const query=matchMedia("(max-width:700px)");
   const update=()=>setMobile(query.matches);
   query.addEventListener("change",update);
   return ()=>query.removeEventListener("change",update);
 },[]);
 useLayoutEffect(()=>{
   const el=rail.current;
   if (!immersive) {
     tabs.current?.querySelectorAll("a").forEach(button => button.style.removeProperty("--strength"));
     return;
   }
   if(!el || selectedIndex<0)return;
   const align=()=>{el.scrollLeft=selectedIndex*el.clientWidth};
   align();
   let width=el.clientWidth;
   const observer=new ResizeObserver(()=>{
     if(width!==el.clientWidth){width=el.clientWidth;align()}
   });
   observer.observe(el);
   const nav=tabs.current!;
   const buttons=Array.from(nav.querySelectorAll("a"));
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
 },[immersive,selectedIndex,collections]);
 useEffect(()=>{
   const el=rail.current;
   if(!immersive || !el)return;
   let timer=0;
   function sync(){
     if(!el?.clientWidth)return;
     const page=el.scrollLeft/el.clientWidth;
     const shelf=shelves[Math.round(page)];
     if(!shelf || shelf.slug===active || Math.abs(page-Math.round(page))>.01)return;
     navigate(collectionPath(shelf.slug),{replace:true,preventScrollReset:true});
   }
   const delay=()=>{clearTimeout(timer);timer=window.setTimeout(sync,130)};
   const event="onscrollend" in el?"scrollend":"scroll";
   const handler=event==="scrollend"?sync:delay;
   el.addEventListener(event,handler);
   return ()=>{clearTimeout(timer);el.removeEventListener(event,handler)};
 },[immersive,shelves,active,navigate]);
 useEffect(()=>{
   const name = current && current.slug !== "favorites" ? current.title : homeTitle;
   if (current) document.title=shelfTitle(current.slug,name);
 },[current,homeTitle]);

 if (!current && !loading && pathname!=="/") return <NotFound/>;
 if (!current) return <main className="page-shell py-12"><h1>{homeTitle}</h1>
   <p role="status">{loading?"Loading collections…":"No collections are published yet."}</p>
 </main>;
 return <><main className={grid?"folio grid-mode":"folio"}>
   {mobile && <button type="button" className="layout-toggle" onClick={switchLayout}
     aria-label={grid?"Switch to immersive view":"Switch to grid view"} title={grid?"Immersive view":"Grid view"}>
     <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
       {grid?<rect x="5" y="2" width="14" height="20" rx="3"/>:
         Array.from({length:9},(_,i)=><rect key={i} x={2+i%3*7} y={2+Math.floor(i/3)*7} width="5" height="5" rx="1"/>)}
     </svg>
   </button>}
   <nav ref={tabs} aria-label="Switch collection">{shelves.map(c=>
     <Link key={c.slug} aria-current={current===c?"page":undefined} to={collectionPath(c.slug)}>
       {originalTabs[c.title] ?? c.title}
     </Link>
   )}</nav>
   <div className="gallery">
   <div className="shelf-rail" ref={rail}>
   {shelves.map(shelf=>{
     const selected=shelf.slug===active;
     if(!immersive && !selected) return null;
     const {slots,overflow}=boardPositions(getAnimeForCollection(shelf.slug));
     const cards=[...slots,...overflow];
     const count=cards.filter(Boolean).length;
     const first=cards.findIndex(Boolean);
     const tiles = cards.map((a,i)=>a?
       <Link key={a.slug} tabIndex={selected?undefined:-1} to={"/anime/"+a.slug} data-first={first===i || undefined} data-show={a.slug} viewTransition>
         {selected && <FeedCover item={a} immersive={immersive} grid={grid} index={i-first}/>}
         <small title="Grid position, not a ranking"><span className="sr-only">Position </span>{String(i+1).padStart(2,"0")}</small>
         <span className="feed-position"><span className="sr-only">Position </span>{cards.slice(0,i+1).filter(Boolean).length} / {count}</span>
         <strong>{a.title}</strong>
       </Link> : (
         <div key={i} className={count ? "empty vacant" : "empty"}>
           {loading ? "Loading…" : count
             ? <span><span aria-hidden="true">✦</span> Coming soon</span>
             : "To be discovered"}
         </div>
       ));
     return <section ref={immersive?attachFeed:undefined} key={shelf.slug} data-shelf={shelf.slug} aria-hidden={!selected} aria-label={shelf.title} className="tiles">
     <div className="first-screen">
     <header className="shelf-intro">
       <div>
         <h1>{shelf.slug==="favorites" ? homeTitle : shelf.title}</h1>
         {shelf.description && <p>{shelf.description}</p>}
         {count<9 && <p className="progress-copy">{count} of 9 selected · Still discovering favorites.</p>}
         {immersive && selected && !loading && count > 0 && <SwipeHint/>}
         {selected && <ShelfActions slug={shelf.slug} slots={slots}/>}
       </div>
     </header>
     {tiles.slice(0,first+1)}
     </div>
     {tiles.slice(first+1)}
   </section>
   })}
   </div>
   </div>
 </main><Footer /></>
}
