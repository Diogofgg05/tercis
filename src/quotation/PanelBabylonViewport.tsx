import {Engine,Scene,ArcRotateCamera,Vector3,Color3,Color4,HemisphericLight,DirectionalLight,MeshBuilder,PBRMaterial,TransformNode,PointerEventTypes,Plane,Camera} from '@babylonjs/core';
import {useEffect,useRef,useState} from 'react';
import type {BudgetItem,PanelSpecification,PanelLayout} from '../types';
import {cabinetSize,structureNominalDepth} from './panelBabylonGeometry';
import {isDoorLine} from './panelCadSteps';
import type {CadStep} from './panelCadSteps';
import {inferPanelType} from './panelVisual';
import {deviceParts} from './panelDeviceGeometry';
import {attachCadGeometry} from './panelBabylonImport';
import type {BabylonCadModels} from './panelBabylonImport';
import {modelKey} from './panelCadImport';

type Props={spec:PanelSpecification;layout:PanelLayout;lines:BudgetItem[];step:CadStep;selected:string;readOnly:boolean;angle:number;models?:BabylonCadModels;onSelect:(id:string)=>void;onMove:(id:string,x:number,y:number)=>void;onDrop:(id:string,x:number,y:number)=>void};
export function PanelBabylonViewport(props:Props){
 const canvas=useRef<HTMLCanvasElement>(null),latest=useRef(props),runtime=useRef<{scene:Scene;camera:ArcRotateCamera;root:TransformNode;engine:Engine}|null>(null),[error,setError]=useState('');
 latest.current=props;
 useEffect(()=>{
  const el=canvas.current;if(!el)return;
  let engine:Engine;
  try{engine=new Engine(el,true,{preserveDrawingBuffer:false,stencil:true});}catch{setError('WebGL indisponível neste dispositivo. Utilize o editor anterior.');return;}
  const scene=new Scene(engine);scene.clearColor=new Color4(.89,.92,.91,1);
  const camera=new ArcRotateCamera('camera',-Math.PI/2,Math.PI/2,2.7,Vector3.Zero(),scene);camera.attachControl(el,true);camera.wheelDeltaPercentage=.015;camera.lowerRadiusLimit=.3;camera.upperRadiusLimit=12;camera.panningSensibility=700;
  const light=new HemisphericLight('ambient',new Vector3(0,1,-1),scene);light.intensity=.85;
  const key=new DirectionalLight('key',new Vector3(-1,-2,3),scene);key.intensity=2;
  const root=new TransformNode('cabinet',scene);runtime.current={scene,camera,root,engine};
  const point=()=>{const p=latest.current,sz=cabinetSize(p.spec),s=1/Math.max(sz.width,sz.height,sz.depth),ray=scene.createPickingRay(scene.pointerX,scene.pointerY,null,camera),z=p.step==='door'?0:sz.depth*s/2-.012;const distance=ray.intersectsPlane(Plane.FromPositionAndNormal(new Vector3(0,0,z),new Vector3(0,0,1)));if(distance===null||distance<0)return null;const hit=ray.origin.add(ray.direction.scale(distance));return {x:hit.x/s+sz.width/2,y:sz.height/2-hit.y/s};};
  let drag:{id:string;x:number;y:number;ox:number;oy:number;node:TransformNode}|null=null;
  scene.onPointerObservable.add(info=>{
   const p=latest.current;
   if(info.type===PointerEventTypes.POINTERDOWN){if(info.event.button!==0)return;const mesh=info.pickInfo?.pickedMesh,meta=mesh?.metadata as {id?:string;node?:TransformNode}|undefined;if(!meta?.id)return;p.onSelect(meta.id);if(p.readOnly||p.step==='preview'||!meta.node)return;const at=point(),r=p.layout.structures.find(x=>x.id===meta.id)??p.layout.placements[meta.id];if(at&&r){drag={id:meta.id,x:at.x,y:at.y,ox:r.x,oy:r.y,node:meta.node};camera.detachControl();}}
   if(info.type===PointerEventTypes.POINTERMOVE&&drag){const at=point();if(at){const sz=cabinetSize(p.spec),s=1/Math.max(sz.width,sz.height,sz.depth);drag.node.position.x=(at.x-drag.x)*s;drag.node.position.y=-(at.y-drag.y)*s;}}
   if(info.type===PointerEventTypes.POINTERUP&&drag){const d=drag;drag=null;camera.attachControl(el,true);const at=point();d.node.position.set(0,0,0);if(at)p.onMove(d.id,d.ox+at.x-d.x,d.oy+at.y-d.y);}
  });
  const cancel=()=>{if(drag){drag.node.position.set(0,0,0);drag=null;camera.attachControl(el,true);}};
  const drop=(e:DragEvent)=>{e.preventDefault();const p=latest.current;if(p.readOnly||p.step==='preview')return;const id=e.dataTransfer?.getData('application/x-tercis-babylon');if(!id)return;const rect=el.getBoundingClientRect();scene.pointerX=(e.clientX-rect.left)*engine.getRenderWidth()/rect.width;scene.pointerY=(e.clientY-rect.top)*engine.getRenderHeight()/rect.height;const at=point();if(at)p.onDrop(id,at.x,at.y);};
  const over=(e:DragEvent)=>e.preventDefault();el.addEventListener('dragover',over);el.addEventListener('drop',drop);window.addEventListener('pointercancel',cancel);window.addEventListener('blur',cancel);
  const observer=new ResizeObserver(()=>engine.resize());observer.observe(el);engine.runRenderLoop(()=>scene.render());
  return()=>{observer.disconnect();el.removeEventListener('dragover',over);el.removeEventListener('drop',drop);window.removeEventListener('pointercancel',cancel);window.removeEventListener('blur',cancel);runtime.current=null;scene.dispose();engine.dispose();};
 },[]);
 useEffect(()=>{const rt=runtime.current;if(!rt)return;const {camera}=rt;camera.alpha=props.step==='preview'?-Math.PI*.67:-Math.PI/2;camera.beta=props.step==='preview'?Math.PI*.43:Math.PI/2;camera.mode=props.step==='preview'?Camera.PERSPECTIVE_CAMERA:Camera.ORTHOGRAPHIC_CAMERA;camera.radius=2.7;},[props.step]);
 useEffect(()=>{
  const rt=runtime.current;if(!rt)return;const {scene,root,camera,engine}=rt;
  for(const n of root.getChildren())n.dispose(false,true);
  const size=cabinetSize(props.spec),s=1/Math.max(size.width,size.height,size.depth),w=size.width*s,h=size.height*s,d=size.depth*s,t=Math.min(.012,w*.025,h*.025,d*.08);
  const mats: PBRMaterial[]=[];
  const mat=(name:string,hex:string,metallic:number,roughness:number)=>{const m=new PBRMaterial(name,scene);m.albedoColor=Color3.FromHexString(hex);m.metallic=metallic;m.roughness=roughness;mats.push(m);return m;};
  const steel=mat('steel','#AAB6BA',.65,.4),plate=mat('plate','#C4CDD0',.5,.55),plastic=mat('duct','#78868D',.05,.72),black=mat('black','#27373D',.05,.55); const palette=new Map<string,PBRMaterial>();
  const box=(parent:TransformNode,name:string,x:number,y:number,z:number,width:number,height:number,depth:number,m:PBRMaterial,id?:string)=>{const b=MeshBuilder.CreateBox(name,{width,height,depth},scene);b.parent=parent;b.position.set(x,y,z);b.material=m;b.isPickable=Boolean(id);if(id)b.metadata={id,node:parent};return b;};
  const xx=(x:number,width:number)=>(x+width/2)*s-w/2,yy=(y:number,height:number)=>h/2-(y+height/2)*s;
  const shell=new TransformNode('shell',scene);shell.parent=root;
  if(props.step!=='door'){
   box(shell,'back',0,0,d/2,w,h,t,steel);
   for(const side of [-1,1]){box(shell,'side',side*(w-t)/2,0,0,t,h,d,steel);box(shell,'rim',side*(w/2-t),0,-d/2,t*2,h,t,steel);box(shell,'cap',0,side*(h-t)/2,0,w,t,d,steel);}
   const p=props.layout.plate;box(shell,'mounting plate',p?xx(p.x,p.width):0,p?yy(p.y,p.height):0,d/2-t*2,p?p.width*s:w*.91,p?p.height*s:h*.91,t,plate);
  }
  const door=new TransformNode('door',scene);door.parent=root;
  if(props.step==='door'){box(door,'door face',0,0,.006,w,h,t,steel);}
  else if(props.step==='preview'){door.position.set(-w/2,0,-d/2);door.rotation.y=props.angle*Math.PI/180;box(door,'door face',w/2,0,0,w,h,t,steel);for(const y of [-h*.32,h*.32])box(door,'hinge',0,y,0,t*2,h*.065,t*3,black);box(door,'handle',w*.92,0,-t,w*.035,h*.085,t*2,black);}
  if(props.step!=='door')for(const r of props.layout.structures){
   const node=new TransformNode(r.id,scene);node.parent=root;const x=xx(r.x,r.width),y=yy(r.y,r.height),rw=r.width*s,rh=r.height*s,dep=structureNominalDepth(r)*s,z=d/2-t*3-dep/2,horizontal=rw>=rh,L=horizontal?rw:rh,B=horizontal?rh:rw;
   const part=(name:string,a:number,b:number,c:number,l:number,wide:number,depth:number,m:PBRMaterial)=>box(node,name,x+(horizontal?a:b),y+(horizontal?b:a),z+c,horizontal?l:wide,horizontal?wide:l,depth,m,r.id);
   const m=r.kind==='rail'?steel:plastic;
   if(r.kind==='rail'){part('DIN web',0,0,dep*.3,L,B*.68,dep*.25,m);for(const side of [-1,1]){part('DIN flange',0,side*B*.33,0,L,B*.1,dep,m);part('DIN lip',0,side*B*.43,-dep*.4,L,B*.14,dep*.2,m);}}
   else{part('duct base',0,0,dep*.4,L,B,dep*.2,m);const n=Math.min(100,Math.max(3,Math.floor(L/(12*s))));for(const side of [-1,1])for(let i=0;i<n;i++)part('slotted finger',-L/2+(i+.5)*L/n,side*B*.43,0,L/n*.6,B*.14,dep,m);part('cover',0,0,-dep*.48,L,B*.65,dep*.08,m);}
  }
  for(const [id,p] of Object.entries(props.layout.placements).slice(0,500)){const line=props.lines.find(l=>l.id===id);if(!line)continue;const onDoor=isDoorLine(props.spec,id);if(props.step==='door'&&!onDoor||props.step==='interior'&&onDoor)continue;const node=new TransformNode(id,scene);node.parent=onDoor?door:root;const modelId=modelKey(line),model=modelId?props.models?.[modelId]:undefined,wm=p.width??model?.sizeMm[0]??size.width/20,hm=p.height??model?.sizeMm[1]??size.height/15,pw=wm*s,ph=hm*s,scale=model?s*Math.min(wm/model.sizeMm[0],hm/model.sizeMm[1]):s,dep=model?model.sizeMm[2]*scale:Math.min(pw,ph)*.65,x=xx(p.x,wm)+(onDoor&&props.step==='preview'?w/2:0),y=yy(p.y,hm),z=onDoor?-t-dep/2:d/2-t*3-dep/2,type=inferPanelType(line);
   if(model){attachCadGeometry(model,scene,node,id,scale,x,y,z);continue;}
   for(const [i,piece] of deviceParts(type).entries()){
    const material=palette.get(piece.color)??mat('device-'+piece.color,piece.color,piece.color==='#A6B4BA'?.5:.05,.55);palette.set(piece.color,material);
    if(piece.shape==='box')box(node,id+'-'+i,x+piece.x*pw,y+piece.y*ph,z+piece.z*dep,piece.w*pw,piece.h*ph,piece.d*dep,material,id);
    else {const mesh=MeshBuilder.CreateCylinder(id+'-'+i,{diameter:1,height:1,tessellation:16},scene);mesh.parent=node;mesh.rotation.x=Math.PI/2;mesh.scaling.set(piece.w*pw,piece.d*dep,piece.h*ph);mesh.position.set(x+piece.x*pw,y+piece.y*ph,z+piece.z*dep);mesh.material=material;mesh.metadata={id,node};}
   }
  }
  const fit=()=>{const ratio=Math.max(.1,engine.getRenderWidth()/Math.max(1,engine.getRenderHeight())),half=Math.max(h*.58,w*.58/ratio);camera.orthoTop=half;camera.orthoBottom=-half;camera.orthoLeft=-half*ratio;camera.orthoRight=half*ratio;};fit();const resize=engine.onResizeObservable.add(fit);
  return()=>{engine.onResizeObservable.remove(resize);for(const n of root.getChildren())n.dispose(false,true);for(const m of mats)m.dispose();};
 },[props.spec,props.layout,props.lines,props.step,props.models,props.angle]);
 useEffect(()=>{const root=runtime.current?.root;if(!root)return;for(const mesh of root.getChildMeshes()){mesh.renderOutline=Boolean(props.selected&&mesh.metadata?.id===props.selected);if(mesh.renderOutline){mesh.outlineColor=Color3.FromHexString('#16865B');mesh.outlineWidth=.001;}}},[props.selected,props.spec,props.layout,props.lines,props.step,props.models,props.angle]);
 return <div className="pb-viewport">{error&&<p role="alert">{error}</p>}<canvas ref={canvas} aria-label="Editor tridimensional do quadro elétrico" tabIndex={0}/></div>;
}
