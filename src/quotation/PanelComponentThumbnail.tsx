import {useState} from 'react';
import type {CadTemplate} from './panelCadModel';

export function PanelComponentThumbnail({template}:{template:CadTemplate}){
 const [failed,setFailed]=useState(false);
 return <span className="pb-thumbnail-holder">{failed?<span className={'pb-component-placeholder pb-component-'+template.kind} aria-hidden="true"/>:<img className="pb-component-thumbnail" src={`${import.meta.env.BASE_URL}cad-components/${template.key}.png`} alt="" loading="lazy" decoding="async" draggable={false} onError={()=>setFailed(true)}/>}</span>;
}
