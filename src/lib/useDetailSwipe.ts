import {useCallback,useEffect,useLayoutEffect,useRef,type PointerEvent,type MouseEvent} from "react";
import {useNavigate} from "react-router-dom";

export function useDetailSwipe(previous?:string,next?:string){
  const navigate=useNavigate();
  const start=useRef<{x:number;y:number;id:number;locked:boolean;width:number;lastX:number;time:number;velocity:number}|null>(null);
  const frame=useRef(0);
  const pending=useRef(0);
  function paint(el:HTMLElement){
    frame.current=0;
    el.style.transform="translate3d("+pending.current+"px,0,0)";
  }
  const wheelUntil=useRef(0);
  const suppress=useRef(false);
  const track=useRef<HTMLDivElement>(null);
  const animation=useRef<Animation|null>(null);

  useLayoutEffect(()=>{
    const el=track.current;
    return ()=>{
      start.current=null;
      cancelAnimationFrame(frame.current);
      frame.current=0;
      animation.current?.cancel();
      animation.current=null;
      el?.style.removeProperty("transform");
      el?.style.removeProperty("--preview-top");
    };
  },[previous,next]);

  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.defaultPrevented||animation.current)return;
      if(e.key!=="ArrowLeft" && e.key!=="ArrowRight")return;
      if(e.target instanceof Element && e.target.closest("nav,footer,input,textarea,select,[contenteditable]"))return;
      // Some browsers leave focus on the page when a menu opens by pointer.
      if(document.querySelector(".collection-disclosure [aria-expanded=true]"))return;
      const slug=e.key==="ArrowLeft"?previous:next;
      if(slug){e.preventDefault();navigate("/anime/"+slug);}
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[previous,next,navigate]);

  const settle=useCallback((el:HTMLElement,offset:number,slug?:string,duration=240)=>{
    start.current=null;
    if(frame.current){
      cancelAnimationFrame(frame.current);
      paint(el);
    }
    const target="translate3d("+offset+"px,0,0)";
    const motion=el.animate([{transform:el.style.transform},{transform:target}],{
      duration:matchMedia("(prefers-reduced-motion: reduce)").matches?0:duration,
      easing:"cubic-bezier(.2,.8,.2,1)",fill:"forwards"
    });
    animation.current=motion;
    motion.onfinish=()=>{
      if(animation.current!==motion)return;
      if(slug)navigate("/anime/"+slug,{replace:true});
      else{
        el.style.removeProperty("transform");
        motion.cancel();
        animation.current=null;
      }
    };
  },[navigate]);

  useEffect(()=>{
    const el=track.current;
    if(!el)return;
    let distance=0, blocked=false, timer=0;
    function wheel(e:WheelEvent){
      if(!el||e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;
      e.preventDefault();
      if(start.current)return;
      const now=performance.now();
      if(now<wheelUntil.current){
        wheelUntil.current=now+180;
        return;
      }
      clearTimeout(timer);
      if(animation.current)blocked=true;
      timer=window.setTimeout(()=>{
        if(distance && !blocked && !animation.current)settle(el,0);
        distance=0;
        blocked=false;
      },180);
      if(blocked)return;
      distance-=e.deltaX*(e.deltaMode===1?16:e.deltaMode===2?el.clientWidth:1);
      el.style.setProperty("--preview-top",window.scrollY+"px");
      const width=el.clientWidth;
      const slug=distance<0?next:previous;
      const drag=slug?Math.min(width,Math.abs(distance)):Math.min(32,Math.abs(distance)*.14);
      el.style.transform="translate3d("+Math.sign(distance)*drag+"px,0,0)";
      if(slug && drag>=width/2){
        wheelUntil.current=now+400;
        settle(el,Math.sign(distance)*width,slug);
      }
    }
    el.addEventListener("wheel",wheel,{passive:false});
    return ()=>{clearTimeout(timer);el.removeEventListener("wheel",wheel)};
  },[previous,next,settle]);

  function move(e:PointerEvent<HTMLDivElement>){
    const point=start.current;
    if(!point||point.id!==e.pointerId)return;
    const el=e.currentTarget;
    const dx=e.clientX-point.x,dy=e.clientY-point.y;
    if(!point.locked){
      if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
      if(Math.abs(dx)<=Math.abs(dy)){start.current=null;return;}
      point.width=el.clientWidth;
      point.locked=true;
      suppress.current=true;
      if(e.buttons && !el.hasPointerCapture(e.pointerId))el.setPointerCapture(e.pointerId);
      el.style.setProperty("--preview-top",window.scrollY+"px");
    }
    const slug=dx<0?next:previous;
    const width=point.width;
    const dt=e.timeStamp-point.time;
    if(dt>0 && e.clientX!==point.lastX){
      const speed=(e.clientX-point.lastX)/dt;
      point.velocity=dt>90 ? speed : .35*point.velocity+.65*speed;
      point.time=e.timeStamp;
      point.lastX=e.clientX;
    }
    const drag=slug?Math.sign(dx)*Math.min(width,Math.abs(dx)):Math.sign(dx)*Math.min(32,Math.abs(dx)*.14);
    pending.current=drag;
    if(!frame.current)frame.current=requestAnimationFrame(()=>paint(el));
  }

  function finish(e:PointerEvent<HTMLDivElement>){
    if(e.type==="pointerup" && start.current?.locked)move(e);
    const point=start.current;
    if(!point||point.id!==e.pointerId)return;
    start.current=null;
    if(!point.locked)return;
    const dx=point.lastX-point.x;
    const speed=e.timeStamp-point.time<90 ? point.velocity : 0;
    const flick=Math.abs(dx)>=Math.max(40,point.width*.16) && speed*Math.sign(dx)>.85;
    const slug=dx<0?next:previous;
    const advance=slug && e.type==="pointerup" && (Math.abs(dx)>=point.width/2 || flick);
    const end=advance?Math.sign(dx)*point.width:0;
    const remaining=Math.abs(end-pending.current);
    const duration=Math.min(260,Math.max(110,remaining/Math.max(.8,Math.abs(speed))));
    settle(e.currentTarget,end,advance?slug:undefined,duration);
  }
  return {
    ref:track,
    onPointerDown(e:PointerEvent<HTMLDivElement>){
      if(!e.isPrimary||e.button!==0||animation.current)return;
      suppress.current=false;
      start.current={x:e.clientX,y:e.clientY,id:e.pointerId,locked:false,width:0,lastX:e.clientX,time:e.timeStamp,velocity:0};
    },
    onPointerMove:move,onPointerUp:finish,onPointerCancel:finish,onLostPointerCapture(e:PointerEvent<HTMLDivElement>){
      // Touch transfers implicit capture from the image to the track.
      if(e.target===e.currentTarget)finish(e);
    },
    onDragStart(e:MouseEvent){e.preventDefault();},
    onClickCapture(e:MouseEvent){
      if(suppress.current && e.detail){e.preventDefault();e.stopPropagation();}
    }
  };
}
