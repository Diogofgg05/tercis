import {useEffect,useRef,useState} from 'react';
import {Stage,Layer,Group,Rect,Line,Text,Circle} from 'react-konva';
import type {BudgetItem,PanelLayout,PanelSpecification} from '../types';
import {inferPanelType,resolvePanelRender} from './panelVisual';
import type {PanelRenderKey} from './panelVisual';
type Props={spec:PanelSpecification;layout:PanelLayout;lines:BudgetItem[];selected:string;readOnly:boolean;zoom:number;snap:boolean;showZones:boolean;conflicts:Set<string>;onSelect:(id:string)=>void;onMove:(id:string,x:number,y:number)=>void;onDrop:(id:string,x:number,y:number)=>void};
function Device({asset,w,h,selected,conflict}:{asset:PanelRenderKey;w:number;h:number;selected:boolean;conflict:boolean}){
 const drive=asset.startsWith('vfd'),dark=drive||asset==='plc-default'||asset==='hmi-default'||asset==='contactor-default',yellow=asset==='safety-relay-default',terminal=asset==='terminal-default',hmi=asset==='hmi-default',supply=asset==='power-supply-default';
 const body=yellow?'#d8b63b':dark?'#343e45':supply?'#9ca8af':'#e0e5e8',pins=terminal?1:drive?5:asset==='plc-default'?6:asset==='contactor-default'?3:4;
 return <Group listening={false}><Rect width={w} height={h} fill={body} stroke={conflict?'#b7443c':selected?'#16865b':'#65757e'} strokeWidth={selected||conflict?2:0.8} strokeScaleEnabled={false} cornerRadius={Math.min(w,h)*.035} shadowColor="#28363c" shadowBlur={5} shadowOffset={{x:2,y:3}} shadowOpacity={.3}/>
 <Rect x={w*.07} y={h*.045} width={w*.86} height={h*.045} fill="#ffffff" opacity={.35}/>
 {!hmi&&[.12,.82].map(y=><Group key={y}>{Array.from({length:pins},(_,i)=><Group key={i}><Rect x={w*(.08+i*.84/pins)} y={h*y} width={w*.7/pins} height={h*.095} fill="#263238" cornerRadius={1}/><Circle x={w*(.08+(i+.42)*.84/pins)} y={h*(y+.0475)} radius={Math.min(w*.2/pins,h*.029)} fill="#aebbc2"/></Group>)}</Group>)}
 {drive||hmi?<><Rect x={w*.16} y={h*.27} width={w*.68} height={h*.36} fill="#172329" cornerRadius={2}/><Rect x={w*.23} y={h*.32} width={w*.54} height={h*(hmi ? .26 : .10)} fill="#8bb1af"/>{!hmi&&['#84949b','#469567','#b54742'].map((c,i)=><Circle key={c} x={w*(.32+i*.18)} y={h*.53} radius={Math.min(w,h)*.045} fill={c}/>)}</>:supply?<>{Array.from({length:7},(_,i)=><Line key={i} points={[w*.15,h*(.27+i*.06),w*.85,h*(.27+i*.06)]} stroke="#52636c" strokeWidth={Math.max(.5,h*.013)}/>)}</>:<><Rect x={w*.17} y={h*.31} width={w*.66} height={h*.33} fill={yellow?'#f2d86a':dark?'#aab6bd':'#f6f7f7'} cornerRadius={1}/><Rect x={w*.36} y={h*.47} width={w*.28} height={h*.11} fill="#34434a"/>{yellow&&[.36,.42,.48].map(y=><Circle key={y} x={w*.24} y={h*y} radius={Math.min(w,h)*.035} fill="#32955f"/>)}</>}
 {drive&&Array.from({length:7},(_,i)=><Line key={i} points={[w*(.12+i*.12),h*.67,w*(.12+i*.12),h*.76]} stroke="#121b21" strokeWidth={Math.max(.5,w*.025)}/>)}
 </Group>;
}
export function PanelCadCanvas({spec,layout,lines,selected,readOnly,zoom,snap,showZones,conflicts,onSelect,onMove,onDrop}:Props){
 const node=useRef<HTMLDivElement>(null),[size,setSize]=useState(600);
 useEffect(()=>{const el=node.current;if(!el)return;const observer=new ResizeObserver(()=>setSize(Math.max(240,el.clientWidth-4)));observer.observe(el);setSize(Math.max(240,el.clientWidth-4));return()=>observer.disconnect();},[]);
 const w=spec.width!,h=spec.height!,scale=Math.min((size-64)/w,560/h)*zoom,pad=32,sw=Math.max(size,w*scale+pad*2),sh=h*scale+pad*2;
 const list=new Map(lines.map(l=>[l.id,l])),step=Math.max(10,Math.ceil(Math.max(w,h)/1200)*50),round=(n:number)=>Math.round(n/(snap?5:0.001))*(snap?5:0.001);
 const coord=(x:number,y:number,cw:number,ch:number)=>({x:Math.min(Math.max(0,w-cw),Math.max(0,round(x))),y:Math.min(Math.max(0,h-ch),Math.max(0,round(y)))});
 return <div ref={node} className="panel-cad-scroll"><div style={{width:sw}} onDragOver={e=>{if(!readOnly){e.preventDefault();e.dataTransfer.dropEffect='move';}}} onDrop={e=>{if(readOnly)return;e.preventDefault();const id=e.dataTransfer.getData('application/x-tercis-panel-line'),rect=e.currentTarget.getBoundingClientRect();if(list.has(id)){const p=coord((e.clientX-rect.left-pad)/scale,(e.clientY-rect.top-pad)/scale,0,0);onDrop(id,p.x,p.y);}}}>
 <Stage width={sw} height={sh} onMouseDown={e=>{if(e.target===e.target.getStage())onSelect('');}}><Layer>
 <Group x={pad} y={pad} scaleX={scale} scaleY={scale}>
 <Rect width={w} height={h} fill="#67757c" stroke="#394a50" strokeWidth={2} strokeScaleEnabled={false} cornerRadius={Math.min(w,h)*.01}/>
 <Rect x={w*.02} y={h*.015} width={w*.96} height={h*.97} fill="#c6ced1" stroke="#e9eef0" strokeWidth={2} strokeScaleEnabled={false}/>
 {layout.plate&&<Rect {...layout.plate} fill="#b9c3c6" stroke="#74858b" strokeWidth={1} strokeScaleEnabled={false}/>}
 {showZones&&(spec.zones??[]).map(z=>z.bounds&&<Group key={z.id} listening={false}><Rect {...z.bounds} fill="#16865b" opacity={.08}/><Rect {...z.bounds} stroke="#577d6a" strokeWidth={1} strokeScaleEnabled={false} dash={[5/scale,4/scale]}/><Text x={z.bounds.x+3/scale} y={z.bounds.y+3/scale} text={z.name} fontSize={10/scale} fill="#385a49"/></Group>)}
 {layout.structures.map(r=><Group key={r.id} x={r.x} y={r.y} listening={false}><Rect width={r.width} height={r.height} fill={r.kind==='rail'?'#dce4e7':'#78878e'} stroke="#53656d" strokeWidth={1} strokeScaleEnabled={false}/>
 {r.kind==='rail'?<Line points={[0,r.height*.25,r.width,r.height*.25,r.width,r.height*.75,0,r.height*.75]} stroke="#8c9da6" strokeWidth={1} strokeScaleEnabled={false}/>:Array.from({length:Math.min(100,Math.max(1,Math.floor(Math.max(r.width,r.height)*scale/8)))},(_,i)=>{const n=Math.min(100,Math.max(1,Math.floor(Math.max(r.width,r.height)*scale/8))),t=(i+.5)/n;return <Line key={i} points={r.width>=r.height?[t*r.width,r.height*.15,t*r.width,r.height*.85]:[r.width*.15,t*r.height,r.width*.85,t*r.height]} stroke="#38484e" strokeWidth={2} strokeScaleEnabled={false}/>;})}
 </Group>)}
 {Object.entries(layout.placements).filter(([id])=>list.has(id)).slice(0,500).map(([id,p])=>{const line=list.get(id)!,cw=p.width??w/30,ch=p.height??h/35,asset=resolvePanelRender(inferPanelType(line),p.width??null).key;return <Group key={id} x={p.x} y={p.y} draggable={!readOnly} onClick={()=>onSelect(id)} onTap={()=>onSelect(id)} onDragStart={()=>onSelect(id)} onDragEnd={e=>{const pos=coord(e.target.x(),e.target.y(),cw,ch);e.target.position(pos);onMove(id,pos.x,pos.y);}}>
 <Rect width={cw} height={ch} fill="transparent"/>{p.width&&p.height?<Device asset={asset} w={cw} h={ch} selected={selected===id} conflict={conflicts.has(id)}/>:<Rect width={cw} height={ch} fill="#f3da91" stroke={selected===id?'#16865b':'#a17a25'} dash={[4/scale,3/scale]} strokeWidth={2} strokeScaleEnabled={false} listening={false}/>}
 {cw*scale>45&&<Text x={2/scale} y={ch+2/scale} width={cw} text={line.reference||line.code||'Artigo'} fontSize={Math.min(11/scale,ch*.2)} fill="#263a31" ellipsis wrap="none" listening={false}/>}
 </Group>;})}
 </Group>
 {Array.from({length:Math.min(100,Math.floor(w/step)+1)},(_,i)=><Group key={'x'+i}><Line points={[pad+i*step*scale,pad-5,pad+i*step*scale,pad]} stroke="#61746a"/>{i%2===0&&<Text x={pad+i*step*scale-10} y={8} width={36} text={String(i*step)} fontSize={9} fill="#52665c"/>}</Group>)}
 {Array.from({length:Math.min(100,Math.floor(h/step)+1)},(_,i)=><Group key={'y'+i}><Line points={[pad-5,pad+i*step*scale,pad,pad+i*step*scale]} stroke="#61746a"/>{i%2===0&&<Text x={0} y={pad+i*step*scale-4} width={24} align="right" text={String(i*step)} fontSize={9} fill="#52665c"/>}</Group>)}
 </Layer></Stage></div></div>;
}
