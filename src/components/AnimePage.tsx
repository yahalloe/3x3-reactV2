import {feedPositions} from "../lib/attachFeed";
import {useDetailSwipe} from "../lib/useDetailSwipe";
import {useEffect} from "react";
import {Link, useParams} from "react-router-dom";
import {Footer} from "./Footer";
import {NotFound} from "../pages/NotFound";
import {getLocalArtwork,useContent} from "../content/ContentProvider";
import {preferredCover} from "../lib/covers";
import {PageSkeleton} from "./PageSkeleton";
import {SavedArtwork} from "./SavedArtwork";
import {Synopsis} from "./Synopsis";
import {OpinionText} from "./OpinionText";

export function AnimePage(){
  const {id}=useParams();
  const {getAnime,getCollection,getAnimeForCollection,loading}=useContent();
  const anime=getAnime(id??"");
  useEffect(()=>{
    if(anime){
      document.title=anime.title+" · yahalloe";
      feedPositions.set(anime.collectionSlug, anime.slug);
    }
  },[anime]);
  const list=anime?getAnimeForCollection(anime.collectionSlug):[];
  const index=list.findIndex(item=>item.id===anime?.id);
  const swipe=useDetailSwipe(list[index-1]?.slug,list[index+1]?.slug);
  if(!anime) return loading?<PageSkeleton/>:<NotFound/>;
  const collection=getCollection(anime.collectionSlug);
  const parent=anime.collectionSlug==="favorites"?"/":"/?shelf="+encodeURIComponent(anime.collectionSlug);
  return <>
    <main className="entry">
      {index >= 0 && list.length > 1 && <nav className="show-navigation" aria-label="Shows in this collection">
        {[-1, 1].map(step => {
          const neighbor = list[index + step];
          const label = step < 0 ? "← Previous" : "Next →";
          return neighbor
            ? <Link key={step} to={"/anime/" + neighbor.slug} title={neighbor.title}
                aria-label={(step < 0 ? "Previous show, " : "Next show, ") + neighbor.title}>{label}</Link>
            : <span key={step} aria-disabled="true">{label}</span>;
        })}
      </nav>}
      <div className="detail-track" {...swipe}>
        {[-1,0,1].map(offset=>{
          const item=list[index+offset];
          return item && <Detail key={item.id} anime={item} offset={offset}
            parent={parent} title={collection?.title} position={index+offset+1} count={list.length}/>;
        })}
      </div>
    </main>
    <Footer/>
  </>
}

export function Detail({anime,offset,parent,title,position,count}:{
  anime:import("../content/ContentProvider").Anime; offset:number; parent:string;
  title?:string; position:number; count:number;
}){
  const cover=preferredCover(anime.slug,anime.detailImageUrl || anime.cardImageUrl,anime.artworkLocked);
  return <article aria-hidden={offset!==0} inert={offset!==0} style={offset?{position:"absolute",left:offset*100+"%",top:"var(--preview-top,0px)",width:"100%"}:undefined}>
        <div className="entry-art">
          <SavedArtwork className="entry-image" priority={offset===0} transitionName={offset===0?"art-"+anime.slug:undefined} title={anime.title}
            sources={[cover,anime.detailImageUrl,anime.cardImageUrl,getLocalArtwork(anime.slug)]}
            focalX={anime.focalX} focalY={anime.focalY}/>
          <Link viewTransition to={parent} className="entry-back" aria-label="Back to collection">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 5l-7 7 7 7"/></svg>
          </Link>
        </div>
        <div className="entry-copy">
          <header>
            <Link to={parent}>{title ?? "Archive"}</Link>
            <span>{position} / {count}</span>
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
        </div>
      </article>;
}
