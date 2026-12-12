import {useEffect,useRef,useState} from 'react';
import type {CadTemplate} from './panelCadModel';

export function PanelComponentThumbnail({template}:{template:CadTemplate}){
 const [image,setImage]=useState(''),host=useRef<HTMLSpanElement>(null);
 useEffect(()=>{const controller=new AbortController(),node=host.current;if(!node)return;const observer=new IntersectionObserver(entries=>{if(!entries.some(entry=>entry.isIntersecting))return;observer.disconnect();void import('./panelComponentThumbnails').then(m=>m.componentThumbnail(template,controller.signal)).then(url=>{if(!controller.signal.aborted)setImage(url);}).catch(()=>{});},{root:node.closest('.pb-library'),rootMargin:'64px'});observer.observe(node);return()=>{observer.disconnect();controller.abort();};},[template]);
 return <span ref={host} className="pb-thumbnail-holder">{image?<img className="pb-component-thumbnail" src={image} alt="" draggable={false}/>:<span className={'pb-component-placeholder pb-component-'+template.kind} aria-hidden="true"/>}</span>;
}
