import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {animate,LayoutGroup,motion,MotionConfig,useReducedMotion} from 'framer-motion';
import {studioMotion} from './motionTokens';

export function StudioMotion({children}:{children:ReactNode}){
  return <MotionConfig reducedMotion="user" transition={studioMotion}><LayoutGroup id="tercis-workspace">{children}</LayoutGroup></MotionConfig>;
}
/** One immediately usable page at a time; no exit queue or duplicated controls. */
export function PageScene({view,children}:{view:string;children:ReactNode}){
  const reduced=useReducedMotion(),positions=useRef(new Map<string,number>());
  useLayoutEffect(()=>{
    window.scrollTo({top:positions.current.get(view)??0,behavior:'instant'});
    const saved=positions.current;
    return()=>{saved.set(view,window.scrollY);};
  },[view]);
  return <motion.div key={view} className="studio-page-scene" data-scene={view}
    initial={reduced?false:{opacity:.55,y:8}} animate={{opacity:1,y:0}}
    transition={reduced?{duration:0}:studioMotion}>{children}</motion.div>;
}
export function Reveal({children,className=''}:{children:ReactNode;className?:string}){
  const reduced=useReducedMotion();
  return <motion.div className={className} data-reveal initial={reduced?false:{opacity:0,y:14}}
    whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.1}}
    transition={reduced?{duration:0}:{duration:.42,ease:studioMotion.ease}}>{children}</motion.div>;
}
/** Animate counts only; monetary values always show their exact final amount. */
export function AnimatedCount({value}:{value:number}){
  const reduced=useReducedMotion(),previous=useRef(value),[displayed,setDisplayed]=useState(value);
  useEffect(()=>{
    if(reduced){setDisplayed(value);previous.current=value;return;}
    const control=animate(previous.current,value,{duration:.4,ease:studioMotion.ease,onUpdate:next=>setDisplayed(Math.round(next))});
    previous.current=value;return()=>control.stop();
  },[value,reduced]);
  return <span className="studio-number"><span aria-hidden="true">{displayed}</span><span className="sr-only">{value}</span></span>;
}
