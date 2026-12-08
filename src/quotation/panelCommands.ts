import type {PanelEditorSettings,PanelLayout,PanelPlacement,PanelRectangle} from '../types';
export const defaultPanelSettings=():PanelEditorSettings=>({grid:10,snap:true,groups:{},locked:[],rotations:{}});
export const settings=(layout:PanelLayout)=>layout.editor??defaultPanelSettings();
export function visuals(layout:PanelLayout):Record<string,PanelPlacement>{return {...Object.fromEntries(layout.structures.map(r=>[r.id,r])),...layout.placements,...layout.copies};}
export function visualRectangle(layout:PanelLayout,id:string,symbol={width:20,height:20}):PanelRectangle{
 const p=layout.placements[id]??layout.copies?.[id]??layout.structures.find(r=>r.id===id);if(!p)throw Error('Elemento visual inexistente.');const rotated=(settings(layout).rotations[id]??0)%180!==0,w=p.width??symbol.width,h=p.height??symbol.height;
 return {x:p.x,y:p.y,width:rotated?h:w,height:rotated?w:h};
}
export function expandedSelection(layout:PanelLayout,ids:string[]){const result=new Set(ids);for(const group of Object.values(settings(layout).groups))if(group.some(id=>result.has(id)))group.forEach(id=>result.add(id));const all=visuals(layout);return [...result].filter(id=>all[id]);}
function positioned(layout:PanelLayout,points:Record<string,{x:number;y:number}>){
 const next=structuredClone(layout),locked=new Set(settings(layout).locked);
 for(const [id,p] of Object.entries(points)){
  if(locked.has(id))continue;
  if(![p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1000000))throw Error('A operação coloca elementos fora dos limites de posição.');
  const point={x:Math.round(p.x*1000)/1000,y:Math.round(p.y*1000)/1000};
  if(next.placements[id])Object.assign(next.placements[id],point);else if(next.copies?.[id])Object.assign(next.copies[id],point);else {const r=next.structures.find(s=>s.id===id);if(r)Object.assign(r,point);}
 }
 return next;
}
/** One translation preserves relative distances. Locked groups never move partially. */
export function translateVisuals(layout:PanelLayout,selection:string[],dx:number,dy:number,snap=false){
 const ids=expandedSelection(layout,selection),all=visuals(layout),config=settings(layout);if(!ids.length||ids.some(id=>config.locked.includes(id)))return layout;
 let x=dx,y=dy;if(snap&&config.snap){const anchor=all[ids[0]],grid=config.grid;x=Math.round((anchor.x+dx)/grid)*grid-anchor.x;y=Math.round((anchor.y+dy)/grid)*grid-anchor.y;}
 x=Math.max(x,-Math.min(...ids.map(id=>all[id].x)));y=Math.max(y,-Math.min(...ids.map(id=>all[id].y)));
 return positioned(layout,Object.fromEntries(ids.map(id=>[id,{x:all[id].x+x,y:all[id].y+y}])));
}
export function arrangeVisuals(layout:PanelLayout,ids:string[],mode:'left'|'top'|'center-x'|'center-y'|'distribute-x'|'distribute-y'){
 const all=visuals(layout),config=settings(layout),selected=ids.filter(id=>all[id]);
 if(selected.length<2||selected.some(id=>config.locked.includes(id)))return layout;
 const groups=Object.values(config.groups).filter(group=>group.some(id=>selected.includes(id)));
 if(groups.some(group=>!group.every(id=>selected.includes(id))))throw Error('Selecione o grupo completo antes de alinhar.');
 const grouped=new Set(groups.flat()),units=[...groups,...selected.filter(id=>!grouped.has(id)).map(id=>[id])];if(units.length<2)return layout;
 const boxes=units.map(members=>{const r=members.map(id=>visualRectangle(layout,id)),x=Math.min(...r.map(p=>p.x)),y=Math.min(...r.map(p=>p.y));return {id:members[0],members,x,y,width:Math.max(...r.map(p=>p.x+p.width))-x,height:Math.max(...r.map(p=>p.y+p.height))-y};});
 const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y)),right=Math.max(...boxes.map(b=>b.x+b.width)),bottom=Math.max(...boxes.map(b=>b.y+b.height)),points:Record<string,{x:number;y:number}>={};
 function place(box:typeof boxes[number],px:number,py:number){for(const id of box.members)points[id]={x:all[id].x+px-box.x,y:all[id].y+py-box.y};}
 if(mode.startsWith('distribute')){
  if(boxes.length<3)return layout;
  const horizontal=mode==='distribute-x',axis=horizontal?'x':'y',size=horizontal?'width':'height';boxes.sort((a,b)=>a[axis]-b[axis]||a.id.localeCompare(b.id));
  const first=boxes[0],last=boxes[boxes.length-1],gap=(last[axis]+last[size]-first[axis]-boxes.reduce((n,b)=>n+b[size],0))/(boxes.length-1);
  if(gap<0)throw Error('Não há espaço para distribuir sem sobreposição.');let offset=first[axis];for(const b of boxes){place(b,horizontal?offset:b.x,horizontal?b.y:offset);offset+=b[size]+gap;}
 }else for(const b of boxes)place(b,mode==='left'?x:mode==='center-x'?(x+right-b.width)/2:b.x,mode==='top'?y:mode==='center-y'?(y+bottom-b.height)/2:b.y);
 return positioned(layout,points);
}
export function duplicateVisuals(layout:PanelLayout,ids:string[],newId:()=>string){
 const next=structuredClone(layout),config=settings(layout),all=visuals(layout),created:string[]=[],mapping=new Map<string,string>();next.copies??={};
 if(expandedSelection(layout,ids).some(id=>config.locked.includes(id)))return {layout,created};
 for(const id of expandedSelection(layout,ids)){
  const p=all[id];if(config.locked.includes(id))continue;const key=newId();created.push(key);mapping.set(id,key);
  const structure=next.structures.find(s=>s.id===id);
  if(structure){if(next.structures.length>=100)throw Error('Limite de 100 trilhos/calhas.');next.structures.push({...structure,id:key,x:p.x+config.grid,y:p.y+config.grid});}
  else {if(Object.keys(next.copies).length>=1000)throw Error('Limite de 1000 cópias gráficas.');next.copies[key]={...p,line_id:next.copies[id]?.line_id??id,x:p.x+config.grid,y:p.y+config.grid};}
  if(config.rotations[id]){next.editor??=structuredClone(config);next.editor.rotations[key]=config.rotations[id];}
 }
 for(const members of Object.values(config.groups))if(members.every(id=>mapping.has(id))){next.editor??=structuredClone(config);next.editor.groups[newId()]=members.map(id=>mapping.get(id)!);}
 return {layout:next,created};
}
export function removeVisuals(layout:PanelLayout,ids:string[]){
 if(expandedSelection(layout,ids).some(id=>settings(layout).locked.includes(id)))return layout;
 const next=structuredClone(layout),config=settings(layout),removed=new Set(expandedSelection(layout,ids).filter(id=>!config.locked.includes(id)));
 for(const id of removed){delete next.placements[id];if(next.copies)delete next.copies[id];}
 next.structures=next.structures.filter(s=>!removed.has(s.id));return pruneVisualSettings(next);
}
export function pruneVisualSettings(layout:PanelLayout){
 const next=structuredClone(layout);if(!next.editor)return next;const ids=new Set(Object.keys(visuals(next)));
 next.editor.locked=next.editor.locked.filter(id=>ids.has(id));next.editor.rotations=Object.fromEntries(Object.entries(next.editor.rotations).filter(([id])=>ids.has(id)));
 next.editor.groups=Object.fromEntries(Object.entries(next.editor.groups).map(([id,members])=>[id,members.filter(k=>ids.has(k))] as const).filter(([,members])=>members.length>1));return next;
}
export type PanelCommand={label:string;before:PanelLayout;after:PanelLayout};
/** Compare the full current layout before undo/redo; external changes invalidate history. */
export function replayPanelCommand(command:PanelCommand,current:PanelLayout,direction:'undo'|'redo'){
 const expected=direction==='undo'?command.after:command.before;
 if(JSON.stringify(expected)!==JSON.stringify(current))throw Error('A configuração mudou fora deste comando. O histórico foi invalidado para preservar a versão atual.');
 return structuredClone(direction==='undo'?command.before:command.after);
}
