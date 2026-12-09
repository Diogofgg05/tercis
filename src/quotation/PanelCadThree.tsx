import {Canvas} from '@react-three/fiber';
import {OrbitControls} from '@react-three/drei';
import type {BudgetItem,PanelLayout,PanelSpecification} from '../types';
import {inferPanelType,resolvePanelRender} from './panelVisual';
type Props={spec:PanelSpecification;layout:PanelLayout;lines:BudgetItem[];selected:string;onSelect:(id:string)=>void};
function Block({x,y,z,w,h,d,color,metal=0,onSelect}:{x:number;y:number;z:number;w:number;h:number;d:number;color:string;metal?:number;onSelect?:()=>void}){
 return <mesh position={[x,y,z]} onClick={onSelect?e=>{e.stopPropagation();onSelect();}:undefined}><boxGeometry args={[w,h,d]}/><meshStandardMaterial color={color} metalness={metal} roughness={.6}/></mesh>;
}
export function PanelCadThree({spec,layout,lines,selected,onSelect}:Props){
 const w=spec.width!,h=spec.height!,s=1/Math.max(w,h),W=w*s,H=h*s,D=(spec.depth&&spec.depth>0?spec.depth:Math.min(w,h)*.18)*s,t=Math.min(W,H)*.018;
 const lookup=new Map(lines.map(l=>[l.id,l]));
 const placed=Object.entries(layout.placements).filter(([id])=>lookup.has(id)).slice(0,200);
 const px=(x:number,width:number)=>(x+width/2)*s-W/2,py=(y:number,height:number)=>H/2-(y+height/2)*s;
 return <div className="panel-cad-three"><Canvas orthographic camera={{position:[1.5,1.05,2.7],zoom:420,near:.01,far:100}} dpr={[1,1.5]} fallback={<p>WebGL indisponível. Utilize a vista frontal.</p>}>
 <color attach="background" args={['#e9edec']}/><ambientLight intensity={1.4}/><directionalLight position={[2,4,5]} intensity={2.2}/>
 <group>
 <Block x={0} y={0} z={-D/2} w={W} h={H} d={t} color="#98a5ab" metal={.5}/>
 <Block x={-W/2+t/2} y={0} z={0} w={t} h={H} d={D} color="#a8b5ba" metal={.5}/>
 <Block x={W/2-t/2} y={0} z={0} w={t} h={H} d={D} color="#a8b5ba" metal={.5}/>
 <Block x={0} y={H/2-t/2} z={0} w={W} h={t} d={D} color="#b4bfc3" metal={.5}/>
 <Block x={0} y={-H/2+t/2} z={0} w={W} h={t} d={D} color="#b4bfc3" metal={.5}/>
 {layout.plate&&<Block x={px(layout.plate.x,layout.plate.width)} y={py(layout.plate.y,layout.plate.height)} z={-D/2+t} w={layout.plate.width*s} h={layout.plate.height*s} d={t*.5} color="#c1cbd0" metal={.6}/>}
 {layout.structures.map(r=><Block key={r.id} x={px(r.x,r.width)} y={py(r.y,r.height)} z={-D/2+t*2} w={r.width*s} h={r.height*s} d={t*1.5} color={r.kind==='rail'?'#dce4e7':'#78878e'} metal={r.kind==='rail' ? .65 : .1}/>)}
 {placed.map(([id,p])=>{const line=lookup.get(id)!,cw=(p.width??w/30)*s,ch=(p.height??h/35)*s,asset=resolvePanelRender(inferPanelType(line),p.width??null).key,dep=Math.min(D*.55,Math.max(t*2,Math.min(cw,ch)*.65)),x=px(p.x,p.width??w/30),y=py(p.y,p.height??h/35),z=-D/2+t*3+dep/2,color=!p.width?'#e1c36d':selected===id?'#16865b':asset==='safety-relay-default'?'#e2c34c':asset.startsWith('vfd')||asset==='plc-default'||asset==='contactor-default'||asset==='hmi-default'?'#343e45':'#dce2e5';return <group key={id}><Block x={x} y={y} z={z} w={cw} h={ch} d={dep} color={color} onSelect={()=>onSelect(id)}/><Block x={x} y={y+ch*.1} z={z+dep/2+t*.12} w={cw*.65} h={ch*.27} d={t*.24} color={asset.startsWith('vfd')||asset==='hmi-default'?'#7b9b9b':'#9ba9af'} onSelect={()=>onSelect(id)}/>{[.35,-.35].map(v=><Block key={v} x={x} y={y+ch*v} z={z+dep/2+t*.1} w={cw*.75} h={ch*.09} d={t*.2} color="#354249" onSelect={()=>onSelect(id)}/>)}</group>;})}
 </group><OrbitControls makeDefault enableDamping minZoom={100} maxZoom={1400}/>
 </Canvas><p>Vista 3D ortográfica · profundidade dos componentes ilustrativa; não constitui validação de encaixe.</p></div>;
}
