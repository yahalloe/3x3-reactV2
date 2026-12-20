import {collectionPath} from "../lib/publicNavigation";
import {knownMalId} from "../lib/jikan";
import {rememberPosition} from "../lib/archivePosition";
import {feedPositions} from "../lib/attachFeed";
import {useDetailSwipe} from "../lib/useDetailSwipe";
import {useEffect} from "react";
import {Link, useParams} from "react-router-dom";
import {Footer} from "./Footer";
import {NotFound} from "../pages/NotFound";
import {type Anime,getLocalArtwork,useContent} from "../content/ContentProvider";
import {preferredCover} from "../lib/covers";
import {PageSkeleton} from "./PageSkeleton";
import {SavedArtwork} from "./SavedArtwork";
import {Synopsis} from "./Synopsis";
import {OpinionText} from "./OpinionText";

// Reuse the detail track’s artwork for the pager so it can use the same cached files.
function detailSources(item: Anime) {
  const cover = preferredCover(item.slug, item.detailImageUrl || item.cardImageUrl, item.artworkLocked);
  return [cover, item.detailImageUrl, item.cardImageUrl, getLocalArtwork(item.slug)];
}

export function AnimePage(){
  const {id}=useParams();
  const {getAnime,getCollection,getAnimeForCollection,loading}=useContent();
  const anime=getAnime(id??"");
  useEffect(()=>{
    if(anime){
      document.title=anime.title+" · Yahallo";
      feedPositions.set(anime.collectionSlug, anime.slug);
      if (!loading) rememberPosition(anime.collectionSlug, { lastAnime: anime.slug, cover: anime.slug });
    }
  },[anime, loading]);
  const list=anime?getAnimeForCollection(anime.collectionSlug):[];
  const index=list.findIndex(item=>item.id===anime?.id);
  const swipe=useDetailSwipe(list[index-1]?.slug,list[index+1]?.slug);
  if(!anime) return loading?<PageSkeleton/>:<NotFound/>;
  const collection=getCollection(anime.collectionSlug);
  const parent=collectionPath(anime.collectionSlug);
  return <>
    <main className="entry">
      <div className="detail-track" {...swipe}>
        {[-1,0,1].map(offset=>{
          const item=list[index+offset];
          return item && <Detail key={item.id} anime={item} offset={offset}
            parent={parent} title={collection?.title} position={index+offset+1} count={list.length}/>;
        })}
      </div>
    </main>
    {index >= 0 && list.length > 1 && <nav className="entry-pager" aria-label="More from this collection">
      {[-1, 1].map(step => {
        const item = list[index + step];
        if (!item) return null;
        const next = step === 1;
        return <Link key={item.id} replace to={"/anime/" + item.slug} rel={next ? "next" : "prev"}>
          <SavedArtwork className="pager-cover" sizes="54px" title="" lazy
            sources={detailSources(item)}
            focalX={item.focalX} focalY={item.focalY}/>
          <span>
            <small>{next ? "Next →" : "← Previous"}</small>
            <strong>{item.title}</strong>
          </span>
        </Link>;
      })}
    </nav>}
    <Footer/>
  </>
}

export function Detail({anime,offset,parent,title,position,count}:{
  anime:Anime; offset:number; parent:string;
  title?:string; position:number; count:number;
}){
  const previewStyle = offset ? {
    position: "absolute" as const,
    left: offset * 100 + "%",
    top: "var(--preview-top,0px)",
    width: "100%",
  } : undefined;
  const mal = knownMalId(anime.slug);
  return <article aria-hidden={offset!==0} inert={offset!==0} style={previewStyle}>
        <div className="entry-art" onLoadCapture={event => {
          // Tint the background only after the actual cover (including a fallback) loads.
          if (event.target instanceof HTMLImageElement) {
            event.currentTarget.style.setProperty("--art", "url(" + JSON.stringify(event.target.currentSrc) + ")");
          }
        }}>
          <SavedArtwork className="entry-image" sizes="(max-width:700px) 100vw, 400px" lazy={offset!==0} priority={offset===0} transitionName={offset===0?"art-"+anime.slug:undefined} title={anime.title}
            sources={detailSources(anime)}
            focalX={anime.focalX} focalY={anime.focalY}/>
          <Link viewTransition to={parent} className="entry-back" aria-label="Back to collection">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 5l-7 7 7 7"/></svg>
          </Link>
        </div>
        <div className="entry-copy">
          <header>
            <Link to={parent}>{title ?? "Archive"}</Link>
            <span>{String(position).padStart(2,"0")} / {String(count).padStart(2,"0")}</span>
            <h1>{anime.title}</h1>
          </header>

          {anime.editorNote && <section className="note">
            <h2>Why it stayed with me</h2>
            {typeof anime.editorNote==="string"?<OpinionText text={anime.editorNote}/>:anime.editorNote}
          </section>}
          {anime.synopsis && <section><h2>Synopsis</h2><Synopsis key={anime.id} text={anime.synopsis}/></section>}
          {anime.streamingProviders.length>0 && <section><h2>Available on</h2><div className="services">
            {anime.streamingProviders.map(provider=>{
              const netflix=provider==="netflix";
              const url=netflix?"https://www.netflix.com/search?q=":"https://www.crunchyroll.com/search?q=";
              return <a key={provider} target="_blank" rel="noreferrer" href={url+encodeURIComponent(anime.title)}>{netflix?"Netflix":"Crunchyroll"}
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M4 12 12 4M4 4h8v8"/>
                </svg>
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            })}
          </div></section>}
          {mal && <a className="text-link mt-6" href={"https://myanimelist.net/anime/"+mal} target="_blank" rel="noreferrer">MyAnimeList ↗</a>}
        </div>
      </article>;
}
