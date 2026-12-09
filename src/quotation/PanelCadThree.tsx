import {Suspense,useRef,useMemo} from 'react';
import {Canvas,useFrame} from '@react-three/fiber';
import {OrbitControls,RoundedBox,useTexture} from '@react-three/drei';
import {MathUtils,SRGBColorSpace,Box3,Vector3} from 'three';
import type {Group} from 'three';
import type {BudgetItem,PanelLayout,PanelSpecification} from '../types';
import {inferPanelType,resolvePanelRender} from './panelVisual';
import type {PanelRenderKey} from './panelVisual';
import {deviceArtworkUri} from './panelDeviceArtwork';
import {modelKey} from './panelCadImport';
import type {CadModel,CadModels} from './panelCadImport';
type Props={spec:PanelSpecification;layout:PanelLayout;lines:BudgetItem[];selected:string;onSelect:(id:string)=>void;models?:CadModels;doorAngle?:number;showDoor?:boolean};
type BlockProps={x:number;y:number;z:number;w:number;h:number;d:number;color:string;metal?:number};
function Block({x,y,z,w,h,d,color,metal=0}:BlockProps){
 return <mesh position={[x,y,z]}><boxGeometry args={[w,h,d]}/><meshStandardMaterial color={color} metalness={metal} roughness={.5}/></mesh>;
}
function Screw({x,y,z,r}:{x:number;y:number;z:number;r:number}){
 return <group position={[x,y,z]}><mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[r,r,r*.35,12]}/><meshStandardMaterial color="#b4bec2" metalness={.8} roughness={.35}/></mesh><Block x={0} y={0} z={r*.2} w={r*1.35} h={r*.22} d={r*.07} color="#37434a"/></group>;
}
function Face({asset,w,h,z}:{asset:PanelRenderKey;w:number;h:number;z:number}){
 const texture=useTexture(deviceArtworkUri(asset));texture.colorSpace=SRGBColorSpace;
 return <mesh position={[0,0,z]}><planeGeometry args={[w,h]}/><meshStandardMaterial map={texture} transparent alphaTest={.3} roughness={.75}/></mesh>;
}
function Device({asset,w,h,d,selected}:{asset:PanelRenderKey;w:number;h:number;d:number;selected:boolean}){
 const dark=asset.startsWith('vfd')||['plc-default','hmi-default','contactor-default'].includes(asset),yellow=asset==='safety-relay-default',drive=asset.startsWith('vfd'),terminal=asset==='terminal-default',supply=asset==='power-supply-default',hmi=asset==='hmi-default';
 const color=yellow?'#d9b737':dark?'#35434a':supply?'#9ca8af':'#e0e5e8',r=Math.min(w,h,d)*.045,front=d/2;
 const pins=terminal?1:drive?5:asset==='plc-default'?6:asset==='contactor-default'?3:4;
 return <group>
 <RoundedBox args={[w,h,d]} radius={r} smoothness={2}><meshStandardMaterial color={color} metalness={supply ? .55 : .08} roughness={.6}/></RoundedBox>
 <Block x={0} y={0} z={-d*.43} w={w*.94} h={h*.88} d={d*.12} color="#53646b" metal={.5}/>
 <Suspense fallback={null}><Face asset={asset} w={w*.98} h={h*.98} z={front+.0004}/></Suspense>
 {!hmi&&[.36,-.36].map(y=><group key={y}>{Array.from({length:pins},(_,i)=>{const x=(i-(pins-1)/2)*w*.78/pins;return <group key={i}><Block x={x} y={y*h} z={front+.0008} w={w*.62/pins} h={h*.075} d={d*.035} color="#202b30"/><Screw x={x} y={y*h} z={front+d*.025} r={Math.min(w*.21/pins,h*.026)}/></group>;})}</group>)}
 {(drive||supply)&&[-1,1].map(side=><group key={side}>{Array.from({length:7},(_,i)=><Block key={i} x={side*w*.499} y={(i-3)*h*.095} z={0} w={Math.max(w*.005,.00015)} h={h*.035} d={d*.65} color="#172126"/>)}</group>)}
 {asset==='breaker-default'&&<RoundedBox args={[w*.42,h*.095,d*.14]} radius={r*.5} smoothness={2} position={[0,h*.015,front+d*.07]}><meshStandardMaterial color="#317b53" roughness={.55}/></RoundedBox>}
 {drive&&[0,1,2].map(i=><mesh key={i} position={[(i-1)*w*.17,-h*.075,front+d*.025]}><sphereGeometry args={[Math.min(w,h)*.035,10,8]}/><meshStandardMaterial color={['#9ba9ad','#439665','#af4642'][i]}/></mesh>)}
 {selected&&<mesh><boxGeometry args={[w*1.025,h*1.025,d*1.025]}/><meshBasicMaterial color="#17a36c" wireframe transparent opacity={.7}/></mesh>}
 </group>;
}
function Imported({model,w,h,d}:{model:CadModel;w:number;h:number;d:number}){
 const object=useMemo(()=>model.scene.clone(true),[model]);
 const size=useMemo(()=>new Box3().setFromObject(object).getSize(new Vector3()),[object]);
 return <group scale={[w/size.x,h/size.y,d/size.z]}><primitive object={object} dispose={null}/></group>;
}
function Structure({kind,w,h,d}:{kind:'rail'|'duct';w:number;h:number;d:number}){
 const vertical=h>w,L=vertical?h:w,B=vertical?w:h;
 return <group rotation={[0,0,vertical?Math.PI/2:0]}>
 {kind==='rail'?<>
 <Block x={0} y={0} z={0} w={L} h={B*.66} d={d*.26} color="#9eacb3" metal={.75}/>
 {[-1,1].map(side=><group key={side}><Block x={0} y={side*B*.33} z={d*.2} w={L} h={B*.08} d={d*.65} color="#b9c5cb" metal={.8}/><Block x={0} y={side*B*.43} z={d*.47} w={L} h={B*.14} d={d*.15} color="#dce4e7" metal={.7}/></group>)}

 </>:<>
 <Block x={0} y={0} z={-d*.25} w={L} h={B} d={d*.25} color="#687880"/>
 {[-1,1].map(side=><group key={side}>{Array.from({length:Math.min(80,Math.max(3,Math.floor(L/Math.max(B*.24,.006))))},(_,i)=>{const n=Math.min(80,Math.max(3,Math.floor(L/Math.max(B*.24,.006))));return <Block key={i} x={-L/2+(i+.5)*L/n} y={side*B*.43} z={0} w={L/n*.59} h={B*.13} d={d} color="#89979d"/>;})}</group>)}
 <Block x={0} y={0} z={d*.53} w={L} h={B*.58} d={d*.1} color="#aeb9bd"/>
 </>}
 </group>;
}
function Door({w,h,d,t,angle}:{w:number;h:number;d:number;t:number;angle:number}){
 const ref=useRef<Group>(null);
 useFrame((_,dt)=>{if(ref.current)ref.current.rotation.y=MathUtils.damp(ref.current.rotation.y,-angle*Math.PI/180,8,Math.min(dt,.1));});
 return <group position={[-w/2,0,d/2]}>
 {[-.32,.32].map(y=><mesh key={y} position={[0,h*y,0]}><cylinderGeometry args={[t*.8,t*.8,h*.07,16]}/><meshStandardMaterial color="#68777e" metalness={.7}/></mesh>)}
 <group ref={ref} rotation={[0,-angle*Math.PI/180,0]}>
 <RoundedBox args={[w,h,t]} radius={t*.35} smoothness={2} position={[w/2,0,0]}><meshStandardMaterial color="#aebbc0" metalness={.45} roughness={.48}/></RoundedBox>
 <Block x={w/2} y={0} z={-t*.65} w={w*.92} h={h*.94} d={t*.3} color="#c2cbd0" metal={.45}/>
 {[-1,1].map(side=><group key={side}><Block x={w/2} y={side*h*.46} z={-t} w={w*.91} h={t*.7} d={t*.7} color="#45575e"/><Block x={w/2+side*w*.45} y={0} z={-t} w={t*.7} h={h*.91} d={t*.7} color="#45575e"/></group>)}
 <RoundedBox args={[t*1.6,h*.08,t*1.2]} radius={t*.35} smoothness={2} position={[w*.91,0,t]}><meshStandardMaterial color="#28363c"/></RoundedBox>
 <Screw x={w*.91} y={-h*.022} z={t*1.7} r={t*.42}/>
 </group></group>;
}
export function PanelCadThree({spec,layout,lines,selected,onSelect,models={},doorAngle=110,showDoor=true}:Props){
 const w=spec.width!,h=spec.height!,s=1/Math.max(w,h),W=w*s,H=h*s,D=(spec.depth&&spec.depth>0?spec.depth:Math.min(w,h)*.18)*s,t=Math.min(W,H,D)*.025;
 const lookup=new Map(lines.map(l=>[l.id,l])),placed=Object.entries(layout.placements).filter(([id])=>lookup.has(id)).slice(0,200);
 const px=(x:number,width:number)=>(x+width/2)*s-W/2,py=(y:number,height:number)=>H/2-(y+height/2)*s;
 return <div className="panel-cad-three"><Canvas orthographic camera={{position:[1.65,1.05,3],zoom:380,near:.01,far:100}} dpr={[1,1.5]} fallback={<p>WebGL indisponível. Utilize a vista frontal.</p>}>
 <color attach="background" args={['#e9edec']}/><ambientLight intensity={1.5}/><directionalLight position={[2,4,5]} intensity={2.2}/><directionalLight position={[-3,1,2]} intensity={.6}/>
 <group>
 <Block x={0} y={0} z={-D/2} w={W} h={H} d={t} color="#98a5ab" metal={.5}/>
 {[-1,1].map(side=><group key={side}><Block x={side*(W/2-t/2)} y={0} z={0} w={t} h={H} d={D} color="#a8b5ba" metal={.5}/><Block x={0} y={side*(H/2-t/2)} z={0} w={W} h={t} d={D} color="#b4bfc3" metal={.5}/><Block x={side*(W/2-t)} y={0} z={D/2} w={t*2} h={H} d={t} color="#bfcbd0" metal={.65}/></group>)}
 {layout.plate&&<group><Block x={px(layout.plate.x,layout.plate.width)} y={py(layout.plate.y,layout.plate.height)} z={-D/2+t*1.5} w={layout.plate.width*s} h={layout.plate.height*s} d={t*.5} color="#c1cbd0" metal={.6}/>{[.025,.975].flatMap(a=>[.025,.975].map(b=><Screw key={a+':'+b} x={px(layout.plate!.x+layout.plate!.width*a,0)} y={py(layout.plate!.y+layout.plate!.height*b,0)} z={-D/2+t*2} r={t*.45}/>))}</group>}
 {layout.structures.map(r=><group key={r.id} position={[px(r.x,r.width),py(r.y,r.height),-D/2+t*3]}><Structure kind={r.kind} w={r.width*s} h={r.height*s} d={Math.min(D*.16,Math.max(t*2,Math.min(r.width,r.height)*s*.6))}/></group>)}
 {placed.map(([id,p])=>{const line=lookup.get(id)!,cw=(p.width??w/30)*s,ch=(p.height??h/35)*s,asset=resolvePanelRender(inferPanelType(line),p.width??null).key,key=modelKey(line),model=key?models[key]:undefined,dep=model?Math.min(D*.9,model.sizeMm[2]*s):Math.min(D*.55,Math.max(t*2,Math.min(cw,ch)*.65));return <group key={id} position={[px(p.x,p.width??w/30),py(p.y,p.height??h/35),-D/2+t*3+dep/2]} onClick={e=>{e.stopPropagation();onSelect(id);}}>{model?<Imported model={model} w={cw} h={ch} d={dep}/>:<Device asset={asset} w={cw} h={ch} d={dep} selected={selected===id}/>}</group>;})}
 {showDoor&&<Door w={W} h={H} d={D} t={t} angle={doorAngle}/>}
 </group><OrbitControls makeDefault enableDamping minZoom={80} maxZoom={1400}/>
 </Canvas><p>Geometria ilustrativa · modelos importados adaptados à ocupação declarada · não valida encaixe nem dissipação.</p></div>;
}
