import {useEffect,useRef,useState} from 'react';
import {ArcRotateCamera} from '@babylonjs/core/Cameras/arcRotateCamera';
import {ArcRotateCameraPointersInput} from '@babylonjs/core/Cameras/Inputs/arcRotateCameraPointersInput';
import {Camera} from '@babylonjs/core/Cameras/camera';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {Plane} from '@babylonjs/core/Maths/math.plane';
import {Engine} from '@babylonjs/core/Engines/engine';
import {Scene} from '@babylonjs/core/scene';
import {configureCadLighting} from './panelCadLighting';
import {createCadQuality} from './panelCadQuality';
import type {VisualComment} from './visualRequests';
import type {VisualAnchor} from './PanelVisualCommunication';
import type {CadCaptureApi} from './panelCadExports';
import type {CadQuality} from './panelVisualExperience';
import {HighlightLayer} from '@babylonjs/core/Layers/highlightLayer';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {InstancedMesh} from '@babylonjs/core/Meshes/instancedMesh';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {PointerDragBehavior} from '@babylonjs/core/Behaviors/Meshes/pointerDragBehavior';
import {PointerEventTypes} from '@babylonjs/core/Events/pointerEvents';
import {CreateSphere} from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import {CreateLineSystem,CreateLines} from '@babylonjs/core/Meshes/Builders/linesBuilder';
import '@babylonjs/core/Culling/ray';
import '@babylonjs/core/Rendering/outlineRenderer';
import '@babylonjs/core/Layers/effectLayerSceneComponent';
const MeshBuilder={CreateSphere,CreateLineSystem,CreateLines};
import {cabinetGeometry,doorGeometry,entityGeometry,ghostMaterial,importedEntityGeometry,material,previewGeometry} from './panelBabylonGeometry';
import type {BabylonCadModel} from './panelBabylonImport';
import {CadSpatialIndex,constrain} from './panelCadConstraints';
import type {Placement} from './panelCadConstraints';
import {footprint,inside} from './panelCadModel';
import type {CadDocument,CadEntity} from './panelCadModel';
export type CadView='front'|'back'|'left'|'right'|'top'|'bottom'|'door_back'|'iso';
export type CadViewportCommand={id:number;action:'fit'|'selection'|'view';view?:CadView};
type Props={onDoorInterior?:()=>void;logoUrl?:string;diff?:{added:string[];removed:string[];changed:string[]};comments?:VisualComment[];activeComment?:string;onCommentSelect?:(id:string)=>void;annotationPicking?:boolean;onAnnotationPoint?:(anchor:VisualAnchor)=>void;onReady?:(api:CadCaptureApi|null)=>void;onContextMenu?:(x:number,y:number,id:string)=>void;quality?:CadQuality;exposure?:number;presentation?:boolean;autoOrbit?:boolean;models?:Record<string,BabylonCadModel>;document:CadDocument;surface:'plate'|'door'|'final';selected:string[];pending:CadEntity|null;readOnly:boolean;grid:number;showGrid:boolean;doorAngle:number;command:CadViewportCommand;pan:boolean;onSelect:(id:string,extend:boolean)=>void;onSelectMany:(ids:string[],extend:boolean)=>void;onPlace:(e:CadEntity)=>void;onMove:(e:CadEntity)=>void;onPreview:(p:Placement|null)=>void;onCancel:()=>void};
type Runtime={viewTween?:{fromAlpha:number;fromBeta:number;fromRadius:number;alpha:number;beta:number;radius?:number;start:number};engine:Engine;scene:Scene;camera:ArcRotateCamera;highlight:HighlightLayer;roots:Map<string,{signature:string;mesh:Mesh;model?:BabylonCadModel}>;cabinet?:TransformNode;door?:TransformNode;cabinetKey?:string;doorKey?:string;ghost?:Mesh;handles:Mesh[];grid?:Mesh;gridKey?:string;cancelDrag?:()=>void;qualityKey?:string;quality?:ReturnType<typeof createCadQuality>};
export function PanelBabylonViewport(props:Props){
 const annotationLayer=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),latest=useRef(props),[runtime,setRuntime]=useState<Runtime>(),[error,setError]=useState('');latest.current=props;
 const marquee=useRef<{start:{x:number;y:number};screen:{x:number;y:number};extend:boolean}|null>(null),[selectionBox,setSelectionBox]=useState<{left:number;top:number;width:number;height:number}|null>(null);
 useEffect(()=>{
  const element=canvas.current;if(!element)return;let r:Runtime|undefined;
  try{
   const engine=new Engine(element,true,{preserveDrawingBuffer:true,stencil:true,adaptToDeviceRatio:false},false),scene=new Scene(engine);
   configureCadLighting(scene);
   const camera=new ArcRotateCamera('Câmara CAD',-Math.PI/2,Math.PI/2,1500,Vector3.Zero(),scene);camera.minZ=1;camera.maxZ=50000;camera.lowerRadiusLimit=50;camera.upperRadiusLimit=30000;camera.wheelDeltaPercentage=.08;camera.panningSensibility=1;camera.inertia=.45;camera.attachControl(element,true);(camera.inputs.attached.pointers as ArcRotateCameraPointersInput).buttons=[1,2];
   const highlight=new HighlightLayer('Seleção',scene);r={engine,scene,camera,highlight,roots:new Map(),handles:[]};const active=r;
   engine.setHardwareScalingLevel(Math.max(1,(window.devicePixelRatio||1)/1.5));
   const resize=new ResizeObserver(()=>{engine.resize();if(camera.mode===Camera.ORTHOGRAPHIC_CAMERA)fit(active,latest.current.document);});resize.observe(element);
   engine.runRenderLoop(()=>{const p=latest.current,tween=active.viewTween;if(tween){tween.radius??=camera.radius;const t=Math.min(1,(performance.now()-tween.start)/320),blend=1-(1-t)**3;camera.alpha=tween.fromAlpha+(tween.alpha-tween.fromAlpha)*blend;camera.beta=tween.fromBeta+(tween.beta-tween.fromBeta)*blend;camera.radius=tween.fromRadius+(tween.radius-tween.fromRadius)*blend;if(t===1)active.viewTween=undefined;}if(p.autoOrbit&&p.presentation)camera.alpha+=engine.getDeltaTime()*.0001;for(const leaf of active.door?.getChildTransformNodes(true)??[]){const target=leaf.metadata?.targetRotation;if(typeof target==='number')leaf.rotation.y+=(target-leaf.rotation.y)*(1-Math.exp(-Math.min(50,engine.getDeltaTime())/140));}scene.render();});
   scene.onPointerObservable.add(info=>{
    const p=latest.current;if(p.presentation)return;const event=info.event as PointerEvent,mesh=info.pickInfo?.pickedMesh,selection=marquee.current;
    if(selection&&info.type===PointerEventTypes.POINTERMOVE){const bounds=element.getBoundingClientRect(),x=event.clientX-bounds.x,y=event.clientY-bounds.y;setSelectionBox({left:Math.min(x,selection.screen.x),top:Math.min(y,selection.screen.y),width:Math.abs(x-selection.screen.x),height:Math.abs(y-selection.screen.y)});return;}
    if(selection&&info.type===PointerEventTypes.POINTERUP){const end=surfacePoint(active,event.clientX,event.clientY);if(end&&Math.abs(end.x-selection.start.x)+Math.abs(end.y-selection.start.y)>3){const minX=Math.min(end.x,selection.start.x),maxX=Math.max(end.x,selection.start.x),minY=Math.min(end.y,selection.start.y),maxY=Math.max(end.y,selection.start.y);p.onSelectMany(p.document.entities.filter(e=>{const f=footprint(e);return e.surface===p.surface&&e.x>=minX&&e.y>=minY&&e.x+f.width<=maxX&&e.y+f.height<=maxY;}).map(e=>e.id),selection.extend);}marquee.current=null;setSelectionBox(null);return;}
    if(info.type!==PointerEventTypes.POINTERDOWN)return;
    if(p.annotationPicking&&event.button===0){const point=surfacePoint(active,event.clientX,event.clientY);if(point)p.onAnnotationPoint?.({x:point.x,y:point.y,surface:p.surface==='door'?'door':'plate',entityId:mesh?.metadata?.cadId});return;}
    if(p.pending&&event.button===0){const point=surfacePoint(active,event.clientX,event.clientY);if(point){const f=footprint(p.pending),placement=constrain(p.document,p.pending,point.x-f.width/2,point.y-f.height/2,p.grid,tolerance(active));if(placement.valid)p.onPlace(placement.entity);else p.onPreview(placement);}return;}
    if(event.button===0&&!mesh?.metadata?.resizeId){const id=mesh?.metadata?.cadId;if(id)p.onSelect(id,event.shiftKey);else if(!p.pan&&p.surface!=='final'){const point=surfacePoint(active,event.clientX,event.clientY),bounds=element.getBoundingClientRect();if(point)marquee.current={start:point,screen:{x:event.clientX-bounds.x,y:event.clientY-bounds.y},extend:event.shiftKey};if(!event.shiftKey)p.onSelect('',false);}}
   });
   const cancel=(e:KeyboardEvent)=>{if(e.key==='Escape'){marquee.current=null;setSelectionBox(null);active.cancelDrag?.();latest.current.onCancel();}};window.addEventListener('keydown',cancel);
   camera.inputs.removeByType('ArcRotateCameraMouseWheelInput');
   const wheel=(event:WheelEvent)=>{event.preventDefault();const factor=event.deltaY>0?1.12:1/1.12;if(camera.mode===Camera.ORTHOGRAPHIC_CAMERA){const before=surfacePoint(active,event.clientX,event.clientY),top=Math.max(15,Math.min(15000,(camera.orthoTop??500)*factor)),aspect=engine.getRenderWidth()/engine.getRenderHeight();camera.orthoTop=top;camera.orthoBottom=-top;camera.orthoLeft=-top*aspect;camera.orthoRight=top*aspect;camera.getProjectionMatrix(true);const after=surfacePoint(active,event.clientX,event.clientY);if(before&&after)camera.target.addInPlace(new Vector3(before.x-after.x,after.y-before.y,0));}else camera.radius=Math.max(50,Math.min(30000,camera.radius*factor));};
   element.addEventListener('wheel',wheel,{passive:false});setRuntime(active);fit(active,latest.current.document);
   return()=>{window.removeEventListener('keydown',cancel);element.removeEventListener('wheel',wheel);resize.disconnect();engine.stopRenderLoop();active.quality?.dispose();scene.dispose();engine.dispose();};
  }catch(e){r?.scene.dispose();r?.engine.dispose();setError(e instanceof Error?e.message:String(e));}
 },[]);
 useEffect(()=>{if(!runtime)return;const r=runtime,observer=r.scene.onAfterRenderObservable.add(()=>{const p=latest.current,canvas=r.engine.getRenderingCanvas();if(!canvas||!annotationLayer.current)return;const bounds=canvas.getBoundingClientRect();for(const element of annotationLayer.current.querySelectorAll<HTMLButtonElement>('[data-comment]')){const comment=p.comments?.find(c=>c.id===element.dataset.comment),entity=comment?.entity_id?p.document.entities.find(e=>e.id===comment.entity_id):undefined;let point:Vector3|undefined;if(comment&&(!entity||r.roots.get(entity.id)?.mesh.isEnabled())&&(p.surface==='final'||comment.surface===p.surface)&&!(p.surface==='final'&&comment.surface==='plate'&&p.doorAngle<10)){point=entity?Vector3.TransformCoordinates(new Vector3(0,0,-entity.depth-1),r.roots.get(entity.id)!.mesh.computeWorldMatrix(true)):new Vector3(comment.x-p.document.cabinet.width/2,p.document.cabinet.height/2-comment.y,-3);}if(!point){element.hidden=true;continue;}const projected=Vector3.Project(point,Matrix.Identity(),r.scene.getTransformMatrix(),r.camera.viewport.toGlobal(r.engine.getRenderWidth(),r.engine.getRenderHeight()));element.hidden=projected.z<0||projected.z>1;element.style.left=projected.x*bounds.width/r.engine.getRenderWidth()+'px';element.style.top=projected.y*bounds.height/r.engine.getRenderHeight()+'px';}});return()=>{r.scene.onAfterRenderObservable.remove(observer);};},[runtime]);
 useEffect(()=>{
  if(!runtime)return;const r=runtime;latest.current.onReady?.({async capture(options={}){
   await new Promise<void>(resolve=>r.scene.onAfterRenderObservable.addOnce(()=>resolve()));
   const canvas=r.engine.getRenderingCanvas();if(!canvas)throw Error('Viewport indisponível.');const width=r.engine.getRenderWidth(),height=r.engine.getRenderHeight(),scale=Math.min((options.maxWidth??2400)/width,1800/height),clear=r.scene.clearColor.clone(),floor=r.scene.getMeshByName('Piso de estúdio'),floorEnabled=floor?.isEnabled(),post=r.camera._postProcesses.slice(),overlays=[r.grid,r.ghost,...r.handles].filter((mesh):mesh is Mesh=>Boolean(mesh)).map(mesh=>({mesh,enabled:mesh.isEnabled()})),highlight=r.highlight.isEnabled;
   try{for(const item of overlays)item.mesh.setEnabled(false);r.highlight.isEnabled=false;if(r.viewTween){r.camera.alpha=r.viewTween.alpha;r.camera.beta=r.viewTween.beta;r.camera.radius=r.viewTween.radius??r.camera.radius;r.viewTween=undefined;}for(const leaf of r.door?.getChildTransformNodes(true)??[])if(typeof leaf.metadata?.targetRotation==='number')leaf.rotation.y=leaf.metadata.targetRotation;
    if(options.transparent){r.scene.clearColor.a=0;floor?.setEnabled(false);for(const process of post)if(process)r.camera.detachPostProcess(process);}
    r.engine.setSize(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)));r.scene.render();return canvas.toDataURL(options.format==='jpeg'?'image/jpeg':'image/png',.96);
   }finally{for(const item of overlays)item.mesh.setEnabled(item.enabled);r.highlight.isEnabled=highlight;r.scene.clearColor.copyFrom(clear);if(floor&&floorEnabled!==undefined)floor.setEnabled(floorEnabled);if(options.transparent)for(const [index,process]of post.entries())if(process)r.camera.attachPostProcess(process,index);r.engine.setSize(width,height);r.scene.render();}
  },async glb(){const {exportCadGlb}=await import('./panelCadExports');return exportCadGlb(r.scene,latest.current.document,latest.current.document.entities.some(e=>Boolean(latest.current.models?.[e.id])));}});return()=>latest.current.onReady?.(null);
 },[runtime]);
 useEffect(()=>{
  if(!runtime)return;const r=runtime,doc=props.document,c=doc.cabinet,key=JSON.stringify(c);
  if(key!==r.cabinetKey){const dimensionsChanged=r.cabinetKey&&JSON.stringify(JSON.parse(r.cabinetKey) as typeof c)!==key;r.cabinet?.dispose(false);r.cabinet=cabinetGeometry(r.scene,doc);r.cabinetKey=key;if(dimensionsChanged)fit(r,doc);}
  r.cabinet?.setEnabled(props.surface!=='door');
  const doorKey=key+':'+(props.surface==='door'?'flat':'hinged')+':'+(props.logoUrl??'');
  if(doorKey!==r.doorKey){for(const node of r.roots.values())node.mesh.parent=null;r.door?.dispose(false);r.door=doorGeometry(r.scene,doc,props.doorAngle,props.surface==='door',props.logoUrl);r.doorKey=doorKey;}
  r.door?.setEnabled(props.surface!=='plate');
  for(const [index,leaf] of (r.door?.getChildTransformNodes(true)??[]).entries()){const sign=c.doors==='double'?(index===0?1:-1):c.hinge==='left'?1:-1;leaf.metadata={...leaf.metadata,targetRotation:props.surface==='door'?0:sign*props.doorAngle*Math.PI/180};}
  const qualityKey=[props.quality??'balanced',c.width,c.height,c.depth,c.plinth,doc.entities.length>250].join(':');if(r.qualityKey!==qualityKey){r.quality?.dispose();r.quality=createCadQuality(r.scene,r.camera,props.quality??'balanced',doc);r.qualityKey=qualityKey;}r.scene.imageProcessingConfiguration.exposure=props.exposure??1;
  const ids=new Set(doc.entities.map(e=>e.id));for(const [id,value] of r.roots)if(!ids.has(id)){value.mesh.dispose(false);r.roots.delete(id);}
  for(const entity of doc.entities){
   const detail=((props.quality==='performance')||doc.entities.length>250||entity.fidelity===1)&&!props.selected.includes(entity.id)?'compact':'full',imported=props.models?.[entity.id],signature=JSON.stringify(entity)+':'+c.width+':'+c.height+':'+detail;let node=r.roots.get(entity.id);
   if(!node||node.signature!==signature||node.model!==imported){node?.mesh.dispose(false);const mesh=imported?importedEntityGeometry(r.scene,entity,doc,imported):entityGeometry(r.scene,entity,doc,detail);node={signature,mesh,model:imported};r.roots.set(entity.id,node);attachDrag(r,mesh,entity.id,latest);}
   const root=node.mesh;root.parent=null;const f=footprint(entity);root.position.set(entity.x+f.width/2-c.width/2,c.height/2-entity.y-f.height/2,0);
   if(entity.surface==='door'&&props.surface==='final'&&r.door){const leafIndex=c.doors==='double'&&entity.x+f.width/2>c.width/2?1:0,sign=c.doors==='double'?(leafIndex===0?1:-1):c.hinge==='left'?1:-1;root.parent=r.door.getChildTransformNodes(true).find(n=>n.name==='Folha '+leafIndex)??r.door;root.position.x+=sign*c.width/2;root.position.z=-4;}
   root.setEnabled(props.surface==='final'||entity.surface===props.surface);
   const behavior=root.getBehaviorByName('PointerDrag') as PointerDragBehavior|null;if(behavior)behavior.enabled=!props.readOnly&&props.surface!=='final'&&!entity.locked&&!props.pending&&!props.pan;
  }
  r.quality?.update(r.scene.meshes,props.surface);
  const gridKey=[c.width,c.height,props.grid,props.showGrid,props.surface].join(':');
  if(r.gridKey!==gridKey){r.grid?.dispose();r.grid=undefined;r.gridKey=gridKey;if(props.showGrid&&props.surface!=='final'){
   const step=Math.max(props.grid||5,Math.ceil(Math.max(c.width,c.height)/100/5)*5),lines:Vector3[][]=[];
   for(let x=20;x<c.width-20;x+=step)lines.push([new Vector3(x-c.width/2,c.height/2-20,-.5),new Vector3(x-c.width/2,-c.height/2+20,-.5)]);
   for(let y=20;y<c.height-20;y+=step)lines.push([new Vector3(-c.width/2+20,c.height/2-y,-.5),new Vector3(c.width/2-20,c.height/2-y,-.5)]);
   const mesh=MeshBuilder.CreateLineSystem('Grelha mm',{lines},r.scene);mesh.color=new Color3(.41,.5,.5);mesh.alpha=.3;mesh.isPickable=false;r.grid=mesh;
  }}
 },[runtime,props.models,props.selected,props.document,props.surface,props.doorAngle,props.readOnly,props.pending,props.pan,props.grid,props.showGrid,props.quality,props.exposure,props.logoUrl]);

 useEffect(()=>{
  if(!runtime)return;const r=runtime;r.highlight.removeAllMeshes();for(const value of r.roots.values())for(const mesh of value.mesh.getChildMeshes()){mesh.renderOutline=false;}for(const [id,node]of r.roots){const color=props.diff?.added.includes(id)?new Color3(.13,.62,.40):props.diff?.removed.includes(id)?new Color3(.77,.27,.25):props.diff?.changed.includes(id)?new Color3(.77,.56,.18):undefined;if(color)for(const mesh of node.mesh.getChildMeshes()){mesh.renderOutline=true;mesh.outlineColor=color;mesh.outlineWidth=1.2;}}for(const id of props.selected)for(const mesh of r.roots.get(id)?.mesh.getChildMeshes()??[]){if(mesh instanceof InstancedMesh){mesh.renderOutline=true;mesh.outlineColor=new Color3(.05,.6,.4);mesh.outlineWidth=1;}else if(mesh instanceof Mesh)r.highlight.addMesh(mesh,new Color3(.05,.6,.4));}
  for(const h of r.handles)h.dispose();r.handles=[];
  if(props.readOnly||props.surface==='final'||props.selected.length!==1)return;
  const entity=props.document.entities.find(e=>e.id===props.selected[0]);if(!entity||entity.locked||!['rail','duct'].includes(entity.kind))return;
  for(const end of ['start','end'] as const){
   const f=footprint(entity),handle=MeshBuilder.CreateSphere('Redimensionar '+end,{diameter:Math.max(9,tolerance(r)*.65),segments:8},r.scene),horizontal=entity.rotation===0;
   handle.position.set(entity.x+(horizontal?(end==='start'?0:f.width):f.width/2)-props.document.cabinet.width/2,props.document.cabinet.height/2-entity.y-(horizontal?f.height/2:end==='start'?0:f.height),-entity.depth-8);
   handle.material=material(r.scene,'#078259');handle.metadata={resizeId:entity.id};r.handles.push(handle);
   const drag=new PointerDragBehavior({dragPlaneNormal:new Vector3(0,0,1)});drag.moveAttached=false;drag.useObjectOrientationForDragging=false;handle.addBehavior(drag);
   let start=Vector3.Zero(),candidate=entity,valid=false,cancelled=false;
   drag.onDragStartObservable.add(ev=>{start=ev.dragPlanePoint.clone();candidate=entity;valid=false;cancelled=false;r.cancelDrag=()=>{cancelled=true;latest.current.onPreview(null);};});
   drag.onDragObservable.add(ev=>{const p=latest.current,delta=horizontal?ev.dragPlanePoint.x-start.x:-(ev.dragPlanePoint.y-start.y),step=p.grid||.1,length=Math.max(10,Math.round((entity.width+(end==='end'?delta:-delta))/step)*step);candidate={...entity,width:length,...(end==='start'?(horizontal?{x:entity.x+entity.width-length}:{y:entity.y+entity.width-length}):{})};valid=inside(candidate,p.document)&&new CadSpatialIndex(p.document).overlaps(candidate).length===0;const nextF=footprint(candidate);const children=p.document.entities.filter(e=>e.railId===candidate.id);if(children.some(e=>{const ef=footprint(e);return e.x<candidate.x||e.y<candidate.y-ef.height||e.x+ef.width>candidate.x+nextF.width&&horizontal||e.y+ef.height>candidate.y+nextF.height&&!horizontal;}))valid=false;p.onPreview({entity:candidate,valid,reason:valid?'Comprimento: '+length+' mm':'Comprimento inválido ou componente fora do carril.',guides:[]});const node=r.roots.get(entity.id)?.mesh;if(node){node.scaling.x=length/entity.width;node.position.x=candidate.x+nextF.width/2-p.document.cabinet.width/2;node.position.y=p.document.cabinet.height/2-candidate.y-nextF.height/2;}});
   drag.onDragEndObservable.add(()=>{const node=r.roots.get(entity.id);if(node){node.mesh.scaling.x=1;node.signature='';}r.cancelDrag=undefined;if(valid&&!cancelled)latest.current.onMove(candidate);else latest.current.onMove(entity);latest.current.onPreview(null);});
  }
 },[runtime,props.models,props.selected,props.document,props.surface,props.readOnly,props.diff]);
 useEffect(()=>{if(!runtime)return;const r=runtime,p=latest.current;if(props.surface==='final'){r.camera.mode=Camera.PERSPECTIVE_CAMERA;setView(r,'iso');}else{r.camera.mode=Camera.ORTHOGRAPHIC_CAMERA;setView(r,'front');}fit(r,p.document);},[runtime,props.surface]);
 useEffect(()=>{if(!runtime)return;const command=props.command,p=latest.current;if(command.action==='view')setView(runtime,command.view??'front',Boolean(p.presentation));if(command.action==='selection'){const list=p.document.entities.filter(e=>p.selected.includes(e.id));if(list.length){const minX=Math.min(...list.map(e=>e.x)),minY=Math.min(...list.map(e=>e.y)),maxX=Math.max(...list.map(e=>e.x+footprint(e).width)),maxY=Math.max(...list.map(e=>e.y+footprint(e).height));fit(runtime,p.document,{x:minX,y:minY,width:maxX-minX,height:maxY-minY});return;}}fit(runtime,p.document);},[runtime,props.command]); // Selection alone never resets the camera.
 useEffect(()=>{if(runtime)(runtime.camera.inputs.attached.pointers as ArcRotateCameraPointersInput).buttons=props.presentation||props.surface==='final'||props.pan?[0,1,2]:[1,2];},[runtime,props.pan,props.presentation,props.surface]);
 function previewAt(clientX:number,clientY:number){if(!runtime||!props.pending)return;const point=surfacePoint(runtime,clientX,clientY);if(!point)return;const f=footprint(props.pending),placement=constrain(props.document,props.pending,point.x-f.width/2,point.y-f.height/2,props.grid,tolerance(runtime));props.onPreview(placement);const ghost=runtime.ghost??previewGeometry(runtime.scene,placement.entity,props.document);ghost.position.set(placement.entity.x+f.width/2-props.document.cabinet.width/2,props.document.cabinet.height/2-placement.entity.y-f.height/2,0);for(const mesh of ghost.getChildMeshes()){mesh.material=ghostMaterial(runtime.scene,placement.valid);mesh.isPickable=false;}ghost.isPickable=false;runtime.ghost=ghost;}
 useEffect(()=>{if(!props.pending&&runtime){runtime.ghost?.dispose(false);runtime.ghost=undefined;}},[runtime,props.pending]);
 return <div className="pb-viewport" data-engine="babylon" data-annotation-picking={props.annotationPicking} onContextMenu={e=>{if(!runtime||props.presentation)return;e.preventDefault();const bounds=canvas.current?.getBoundingClientRect();if(!bounds)return;const pick=runtime.scene.pick((e.clientX-bounds.x)*runtime.engine.getRenderWidth()/bounds.width,(e.clientY-bounds.y)*runtime.engine.getRenderHeight()/bounds.height);props.onContextMenu?.(e.clientX,e.clientY,pick?.pickedMesh?.metadata?.cadId??'');}} onDragOver={e=>{if(!props.readOnly&&props.surface!=='final'){e.preventDefault();previewAt(e.clientX,e.clientY);}}} onDrop={e=>{e.preventDefault();if(!runtime||props.readOnly||!props.pending)return;const point=surfacePoint(runtime,e.clientX,e.clientY);if(point){const f=footprint(props.pending),result=constrain(props.document,props.pending,point.x-f.width/2,point.y-f.height/2,props.grid,tolerance(runtime));if(result.valid)props.onPlace(result.entity);else props.onPreview(result);}}} onPointerMove={e=>{if(props.pending)previewAt(e.clientX,e.clientY);}}>
  <canvas ref={canvas} aria-label="Área de montagem Babylon.js" tabIndex={0}/>{error&&<div className="pb-webgl-error" role="alert">Não foi possível iniciar WebGL: {error}</div>}
  {!props.presentation&&selectionBox&&<div className="pb-selection-box" style={selectionBox}/>}
  {!props.presentation&&<div className="pv-annotation-layer" ref={annotationLayer}>{props.comments?.filter(c=>!c.parent_id&&!c.resolved).map((comment,index)=><button type="button" key={comment.id} data-comment={comment.id} aria-label={'Anotação '+(index+1)+': '+comment.body} className={props.activeComment===comment.id?'is-active':''} onClick={()=>props.onCommentSelect?.(comment.id)}>{index+1}</button>)}</div>}
  <div className="pb-viewcube" aria-label="ViewCube" hidden={props.presentation}>{(['front','back','left','right','top','bottom','door_back','iso'] as const).map((view,i)=><button type="button" key={view} onClick={()=>{if(view==='door_back'&&props.onDoorInterior){props.onDoorInterior();return;}if(runtime){setView(runtime,view,true);fit(runtime,props.document);}}}>{['Frente','Trás','Esquerda','Direita','Topo','Inferior','Porta interior','3D'][i]}</button>)}</div>
 </div>;
}
function setView(r:Runtime,view:CadView,smooth=false){const fromAlpha=r.camera.alpha,fromBeta=r.camera.beta,fromRadius=r.camera.radius;const angles:Record<CadView,[number,number]>={front:[-Math.PI/2,Math.PI/2],back:[Math.PI/2,Math.PI/2],left:[-Math.PI,Math.PI/2],right:[0,Math.PI/2],top:[-Math.PI/2,.01],bottom:[-Math.PI/2,Math.PI-.01],door_back:[Math.PI/2,Math.PI/2],iso:[-Math.PI/2-.55,Math.PI/2-.3]};[r.camera.alpha,r.camera.beta]=angles[view];if(smooth&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){let alpha=r.camera.alpha;while(alpha-fromAlpha>Math.PI)alpha-=Math.PI*2;while(alpha-fromAlpha< -Math.PI)alpha+=Math.PI*2;r.viewTween={fromAlpha,fromBeta,fromRadius,alpha,beta:r.camera.beta,start:performance.now()};}else r.viewTween=undefined;}
function fit(r:Runtime,doc:CadDocument,rect?:{x:number;y:number;width:number;height:number}){
 const c=doc.cabinet,aspect=Math.max(.1,r.engine.getRenderWidth()/Math.max(1,r.engine.getRenderHeight())),w=rect?.width??c.width,h=rect?.height??c.height;let extent=Math.max(h,w/aspect)*.65;
 r.camera.target.copyFrom(rect?new Vector3(rect.x+w/2-c.width/2,c.height/2-rect.y-h/2,0):Vector3.Zero());
 if(!rect){
  let min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);const points:Vector3[]=[];
  for(const mesh of r.scene.meshes)if(mesh.isEnabled()&&mesh.isVisible&&mesh.getTotalVertices()>0&&mesh.name!=='Piso de estúdio'&&!mesh.name.startsWith('Redimensionar')&&mesh!==r.grid&&mesh.parent!==r.ghost){mesh.computeWorldMatrix(true);const bounds=mesh.getBoundingInfo().boundingBox;min=Vector3.Minimize(min,bounds.minimumWorld);max=Vector3.Maximize(max,bounds.maximumWorld);points.push(...bounds.vectorsWorld);}
  if(Number.isFinite(min.x)){const center=min.add(max).scale(.5);r.camera.target.copyFrom(center);const view=r.camera.getViewMatrix(true);let vw=0,vh=0;for(const p of points){const v=Vector3.TransformCoordinates(p,view);vw=Math.max(vw,Math.abs(v.x));vh=Math.max(vh,Math.abs(v.y));}extent=Math.max(vh,vw/aspect)*1.18;if(r.camera.mode===Camera.PERSPECTIVE_CAMERA){const tanY=Math.tan(r.camera.fov/2),tanX=tanY*aspect,oldRadius=r.camera.radius;let radius=100;for(const point of points){const v=Vector3.TransformCoordinates(point,view),offset=v.z-oldRadius;radius=Math.max(radius,Math.abs(v.x)/tanX-offset,Math.abs(v.y)/tanY-offset);}r.camera.radius=radius*1.12;}}
 }
 if(r.camera.mode===Camera.ORTHOGRAPHIC_CAMERA||rect)r.camera.radius=Math.max(100,extent/Math.tan(r.camera.fov/2)*1.5);
 r.camera.orthoTop=extent;r.camera.orthoBottom=-extent;r.camera.orthoLeft=-extent*aspect;r.camera.orthoRight=extent*aspect;
}
function surfacePoint(r:Runtime,clientX:number,clientY:number){const rect=r.engine.getRenderingCanvas()!.getBoundingClientRect(),ray=r.scene.createPickingRay((clientX-rect.left)*r.engine.getRenderWidth()/rect.width,(clientY-rect.top)*r.engine.getRenderHeight()/rect.height,null,r.camera),distance=ray.intersectsPlane(new Plane(0,0,1,0));if(distance===null)return null;const p=ray.origin.add(ray.direction.scale(distance)),c=latestCabinet(r);return {x:p.x+c.width/2,y:c.height/2-p.y};}
function latestCabinet(r:Runtime):CadDocument['cabinet']{return JSON.parse(r.cabinetKey??'{"width":600,"height":800}') as CadDocument['cabinet'];}
function tolerance(r:Runtime){return Math.max(2,Math.min(30,Math.abs((r.camera.orthoTop??500)-(r.camera.orthoBottom??-500))/Math.max(1,r.engine.getRenderHeight())*10));}
function attachDrag(r:Runtime,mesh:Mesh,id:string,latest:{current:Props}){
 const drag=new PointerDragBehavior({dragPlaneNormal:new Vector3(0,0,1)});drag.moveAttached=false;drag.useObjectOrientationForDragging=false;drag.updateDragPlane=false;mesh.addBehavior(drag);
 let start=Vector3.Zero(),original:CadEntity|undefined,result:Placement|undefined,cancelled=false;
 drag.onDragStartObservable.add(ev=>{const p=latest.current;original=p.document.entities.find(e=>e.id===id);start=ev.dragPlanePoint.clone();result=undefined;cancelled=false;p.onSelect(id,(ev.pointerInfo?.event as PointerEvent|undefined)?.shiftKey??false);r.cancelDrag=()=>{cancelled=true;restore();p.onPreview(null);};});
 function restore(){const p=latest.current;if(!original)return;for(const e of p.document.entities.filter(e=>e.id===id||e.railId===id)){const node=r.roots.get(e.id)?.mesh,f=footprint(e);if(node)node.position.set(e.x+f.width/2-p.document.cabinet.width/2,p.document.cabinet.height/2-e.y-f.height/2,0);}}
 drag.onDragObservable.add(ev=>{const p=latest.current;if(!original||cancelled)return;const ignore=new Set(p.document.entities.filter(e=>e.railId===id).map(e=>e.id));result=constrain(p.document,original,original.x+ev.dragPlanePoint.x-start.x,original.y-ev.dragPlanePoint.y+start.y,p.grid,tolerance(r),new CadSpatialIndex(p.document),ignore);
  const dx=result.entity.x-original.x,dy=result.entity.y-original.y;for(const child of p.document.entities.filter(e=>e.railId===id)){const next={...child,x:child.x+dx,y:child.y+dy};if(!inside(next,p.document)||new CadSpatialIndex(p.document).overlaps(next,new Set([id,...ignore])).length)result.valid=false;const node=r.roots.get(child.id)?.mesh,f=footprint(next);if(node)node.position.set(next.x+f.width/2-p.document.cabinet.width/2,p.document.cabinet.height/2-next.y-f.height/2,0);}
  const f=footprint(result.entity);mesh.position.set(result.entity.x+f.width/2-p.document.cabinet.width/2,p.document.cabinet.height/2-result.entity.y-f.height/2,0);p.onPreview(result);
 });
 drag.onDragEndObservable.add(()=>{r.cancelDrag=undefined;if(result?.valid&&!cancelled)latest.current.onMove(result.entity);else restore();latest.current.onPreview(null);});
}
