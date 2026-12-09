import type {BudgetItem,PanelLayout,PanelSpecification} from '../types';
import {inferPanelType,resolvePanelRender} from './panelVisual';
import type {PanelRenderKey} from './panelVisual';

/** Original schematic device faces, shared between both views. No manufacturer's likeness
 * or electrical rating is implied. Width/height are supplied by the existing layout. */
export function PanelDeviceFace({asset,width,height}:{asset:PanelRenderKey;width:number;height:number}){
 const dark='#323b43',metal='#8e9ba3',light='#dce2e5',black='#1b252b';
 const pins=(n:number,y:number)=>Array.from({length:n},(_,i)=><g key={i}><rect x={9+i*82/n} y={y} width={66/n} height="10" rx="1" fill={black}/><circle cx={9+i*82/n+33/n} cy={y+5} r={Math.min(3,22/n)} fill={metal}/></g>);
 const vents=(n:number,y:number)=>Array.from({length:n},(_,i)=><path key={i} d={`M${12+i*76/n} ${y}v14`} stroke={black} strokeWidth="2"/>);
 const vfd=asset.startsWith('vfd-');
 return <svg width={width} height={height} viewBox="0 0 100 120" preserveAspectRatio="none" aria-hidden="true" pointerEvents="none" className="panel-device-face">
  <rect x="1" y="1" width="98" height="118" rx="4" fill={asset==='safety-relay-default'?'#e4c54b':light} stroke="#34434a" strokeWidth="2"/>
  <path d="M5 6H95V12H12V114H5Z" fill="#fff" opacity=".42"/>
  {vfd?<><rect x="8" y="7" width="84" height="106" rx="4" fill={dark}/>{vents(asset==='vfd-large'?10:6,13)}<rect x="23" y="34" width="54" height="43" rx="3" fill={black}/><rect x="30" y="40" width="40" height="13" rx="2" fill="#9dc7b0"/><circle cx="50" cy="65" r="7" fill={metal}/><circle cx="34" cy="65" r="4" fill="#51a379"/><circle cx="66" cy="65" r="4" fill="#b84d49"/>{vents(asset==='vfd-large'?12:7,84)}{pins(5,102)}</>
  :asset==='contactor-default'?<>{pins(3,8)}<rect x="12" y="24" width="76" height="72" rx="3" fill={dark}/><rect x="24" y="36" width="52" height="28" rx="2" fill={light}/><rect x="38" y="70" width="24" height="13" rx="2" fill={black}/>{pins(3,102)}</>
  :asset==='safety-relay-default'||asset==='relay-default'?<>{pins(4,8)}<rect x="13" y="25" width="74" height="68" rx="3" fill={asset==='safety-relay-default'?'#f0d969':light}/>{[0,1,2].map(i=><g key={i}><circle cx="25" cy={36+i*17} r="5" fill="#4a976c"/><path d={`M38 ${36+i*17}h34`} stroke={dark} strokeWidth="3"/></g>)}{pins(4,102)}</>
  :asset==='terminal-default'?<><rect x="19" y="9" width="62" height="102" fill={dark}/>{[24,78].map(y=><g key={y}><rect x="28" y={y} width="44" height="20" rx="3" fill={metal}/><circle cx="50" cy={y+10} r="9" fill={black}/></g>)}<rect x="27" y="51" width="46" height="19" fill="#eee"/></>
  :asset==='breaker-default'?<>{pins(2,8)}<rect x="10" y="28" width="80" height="64" rx="2" fill="#eef0f1"/><rect x="30" y="38" width="40" height="45" rx="3" fill={dark}/><rect x="35" y="44" width="30" height="13" fill={black}/><rect x="35" y="65" width="30" height="10" fill={metal}/>{pins(2,102)}</>
  :asset==='power-supply-default'?<><rect x="10" y="9" width="80" height="100" fill={metal}/>{vents(8,19)}{vents(8,42)}<rect x="15" y="65" width="70" height="21" rx="2" fill={light}/><circle cx="24" cy="75" r="4" fill="#4a976c"/>{pins(4,99)}</>
  :asset==='plc-default'?<><rect x="10" y="9" width="80" height="101" rx="3" fill={dark}/>{pins(6,12)}<rect x="15" y="28" width="70" height="50" rx="2" fill="#75858d"/>{Array.from({length:6},(_,i)=><circle key={i} cx={22+i*11} cy="37" r="3" fill="#65c78a"/>)}<rect x="20" y="48" width="29" height="22" rx="2" fill={black}/><rect x="55" y="48" width="25" height="22" rx="2" fill={black}/>{pins(6,97)}</>
  :asset==='hmi-default'?<><rect x="7" y="7" width="86" height="106" rx="4" fill={dark}/><rect x="13" y="15" width="74" height="82" rx="2" fill="#a1b9c9"/><rect x="19" y="23" width="62" height="11" fill="#426675"/><rect x="19" y="42" width="27" height="20" fill="#cfe4eb"/><rect x="54" y="42" width="27" height="20" fill="#cfe4eb"/></>
  :<><rect x="13" y="14" width="74" height="92" rx="4" fill={dark}/><rect x="23" y="28" width="54" height="25" rx="2" fill={light}/>{pins(3,89)}</>}
 </svg>;
}

type Props={spec:PanelSpecification;layout:PanelLayout;lines:BudgetItem[];selected:string;onSelect:(id:string)=>void};
export function PanelPerspective({spec,layout,lines,selected,onSelect}:Props){
 const w=spec.width!,h=spec.height!,scale=Math.min(1,580/w,650/h),W=w*scale,H=h*scale;
 // Deliberately illustrative extrusion: actual component depths are not available in schema 1.
 const d=Math.min(100,W*.18),t=d*.45,edge=Math.max(5,Math.min(W,H)*.025);
 const lookup=new Map(lines.map(line=>[line.id,line]));
 const plate=layout.plate;
 const placed=Object.entries(layout.placements).filter(([id])=>lookup.has(id)).slice(0,200);
 return <div className="panel-perspective-stage">
  <svg viewBox={`-28 -35 ${W+d+65} ${H+t+85}`} role="group" aria-label="Vista 2.5D ilustrativa do quadro" style={{width:'100%',maxHeight:680}}>
   <polygon points={`0,0 ${d},${-t} ${W+d},${-t} ${W},0`} fill="#b8c2c7" stroke="#718188"/>
   <polygon points={`${W},0 ${W+d},${-t} ${W+d},${H-t} ${W},${H}`} fill="#87969e" stroke="#64757c"/>
   <rect width={W} height={H} rx="3" fill="#67767e" stroke="#394a50"/>
   <rect x={edge} y={edge} width={Math.max(0,W-2*edge)} height={Math.max(0,H-2*edge)} fill="#c9d0d3" stroke="#eaf0f1"/>
   <g transform={`scale(${scale})`}>
    {plate&&<rect x={plate.x} y={plate.y} width={plate.width} height={plate.height} fill="#b4bec2" stroke="#6b7b82" strokeWidth={2/scale}/>}
    {layout.structures.map(r=><g key={r.id} transform={`translate(${r.x} ${r.y})`}>
     <rect width={r.width} height={r.height} fill={r.kind==='rail'?'#dce2e4':'#76858b'} stroke="#485a60" strokeWidth={1/scale}/>
     {r.kind==='rail'?<><path d={`M0 ${r.height*.2}H${r.width}M0 ${r.height*.8}H${r.width}`} stroke="#84969f" strokeWidth={2/scale}/></>:Array.from({length:Math.min(100,Math.max(1,Math.floor(Math.max(r.width,r.height)*scale/9)))},(_,i)=>{
       const horizontal=r.width>=r.height,n=Math.min(100,Math.max(1,Math.floor(Math.max(r.width,r.height)*scale/9)));return horizontal?<path key={i} d={`M${(i+.5)*r.width/n} ${r.height*.18}V${r.height*.82}`} stroke="#27383f" strokeWidth={2/scale}/>:<path key={i} d={`M${r.width*.18} ${(i+.5)*r.height/n}H${r.width*.82}`} stroke="#27383f" strokeWidth={2/scale}/>;
     })}
    </g>)}
    {placed.map(([id,p])=>{const line=lookup.get(id)!,cw=p.width??w/30,ch=p.height??h/35,extrude=Math.min(cw*.12,ch*.08,8/scale),asset=resolvePanelRender(inferPanelType(line),p.width??null).key;return <g key={id} role="button" tabIndex={0} aria-label={'Selecionar '+(line.reference||line.code||line.description)} aria-pressed={selected===id} transform={`translate(${p.x} ${p.y})`} onClick={()=>onSelect(id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(id);}}} style={{cursor:'pointer'}}>
     <title>{line.description} · {line.quantity} {line.unit||'un'} · desenho genérico</title>
     <polygon points={`0,0 ${extrude},${-extrude} ${cw+extrude},${-extrude} ${cw},0`} fill="#a9b5b9"/>
     <polygon points={`${cw},0 ${cw+extrude},${-extrude} ${cw+extrude},${ch-extrude} ${cw},${ch}`} fill="#49575e"/>
     <PanelDeviceFace asset={asset} width={cw} height={ch}/>
     <rect width={cw} height={ch} fill="none" stroke={selected===id?'#16865b':p.width?'#54636a':'#c48825'} strokeWidth={(selected===id?3:1)/scale} strokeDasharray={p.width?undefined:'4 3'}/>
    </g>;})}
   </g>
   <path d={`M0 ${H+22}H${W}M0 ${H+16}v12M${W} ${H+16}v12`} stroke="#63746f"/>
   <text x={W/2} y={H+39} textAnchor="middle" fill="#344b42" fontSize="12">{w} mm</text>
   <text x={-10} y={H/2} transform={`rotate(-90 -10 ${H/2})`} textAnchor="middle" fill="#344b42" fontSize="12">{h} mm</text>
  </svg>
  <p>Perspetiva ilustrativa · {placed.length} linhas BOM · profundidades gráficas não representam medidas reais.</p>
 </div>;
}
