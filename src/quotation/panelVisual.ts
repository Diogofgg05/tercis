import type {BudgetItem,PanelLayout,PanelRectangle,PanelSpecification} from '../types';

export type PanelComponentType='safety_relay'|'contactor'|'terminal'|'breaker'|'power_supply'|'plc'|'hmi'|'vfd'|'relay'|'other';
export type MountType='din'|'plate'|'door'|'unknown';
export type PanelZone='power'|'protection'|'supply'|'control'|'automation'|'communication'|'terminals'|'door'|'custom';
export type PanelRenderKey='safety-relay-default'|'contactor-default'|'terminal-default'|'breaker-default'|'power-supply-default'|'plc-default'|'hmi-default'|'vfd-small'|'vfd-medium'|'vfd-large'|'relay-default'|'component-default';
export type PanelRenderAsset={key:PanelRenderKey;label:string;variant:'default'|'small'|'medium'|'large';illustrative:true};
export type PanelComponent={id:string;type:PanelComponentType;manufacturer:string;reference:string;description:string;widthMm:number|null;heightMm:number|null;depthMm:number|null;mountType:MountType;quantity:number;commercialQuantity:number;renderKey:PanelRenderKey;renderVariant:PanelRenderAsset['variant'];source:string;zone:PanelZone};
export type PanelLayoutItem={id:string;lineId:string;ordinal:number;component:PanelComponent;rect:PanelRectangle};
export type PanelContainer={widthMm:number;heightMm:number;depthMm:number|null;plate:PanelRectangle;source:string};
export type Rail=PanelRectangle&{id:string;kind:'rail';label:string;source:string;verified:true};
export type Duct=PanelRectangle&{id:string;kind:'duct';label:string;source:string;verified:true};
export type TechnicalInput={widthMm:number|null;heightMm:number|null;depthMm:number|null;mountType:MountType;source:string;type?:PanelComponentType};
export type PanelPlanOptions={container:PanelContainer;railHeightMm:number;ductWidthMm:number;gapMm:number;structureSource:string};
export type PanelPlan={container:PanelContainer;layout:PanelLayout;items:PanelLayoutItem[];unplaced:{id:string;reference:string;reason:string}[];zones:{kind:PanelZone;bounds:PanelRectangle;lineIds:string[]}[]};

export const componentLabels:Record<PanelComponentType,string>={safety_relay:'Relé de segurança',contactor:'Contactor',terminal:'Borne',breaker:'Disjuntor / proteção',power_supply:'Fonte de alimentação',plc:'PLC / automação',hmi:'HMI',vfd:'Variador',relay:'Relé',other:'Outro componente'};
export const mountLabels:Record<MountType,string>={din:'Carril DIN',plate:'Chapa',door:'Porta',unknown:'Por confirmar'};
export const zoneLabels:Record<PanelZone,string>={power:'Potência',protection:'Proteção',supply:'Alimentação',control:'Comando',automation:'Automação',communication:'Comunicação',terminals:'Bornes',door:'Porta',custom:'Outros'};
const fold=(s:string)=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const validSize=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1000000;
const validCoordinate=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1000000;
const validSource=(s:string)=>s.trim().length>0&&s.trim().length<=240;
const asset=(key:PanelRenderKey,label:string,variant:PanelRenderAsset['variant']='default'):PanelRenderAsset=>({key,label,variant,illustrative:true});
const defaultAssets:Record<Exclude<PanelComponentType,'vfd'>,PanelRenderAsset>={
 safety_relay:asset('safety-relay-default','Relé de segurança'),contactor:asset('contactor-default','Contactor'),terminal:asset('terminal-default','Borne'),breaker:asset('breaker-default','Disjuntor'),power_supply:asset('power-supply-default','Fonte'),plc:asset('plc-default','PLC'),hmi:asset('hmi-default','HMI'),relay:asset('relay-default','Relé'),other:asset('component-default','Componente')
};
export const panelRenderAssets:PanelRenderAsset[]=[...Object.values(defaultAssets),asset('vfd-small','Variador compacto','small'),asset('vfd-medium','Variador médio','medium'),asset('vfd-large','Variador grande','large')];
/** Visual variants are illustrative style buckets, never manufacturer dimensions or mounting recommendations. */
export function resolvePanelRender(type:PanelComponentType,widthMm:number|null):PanelRenderAsset{
 if(type!=='vfd')return defaultAssets[type];
 if(!validSize(widthMm))return asset('component-default','Variador sem dimensões confirmadas');
 return widthMm<=75?asset('vfd-small','Variador compacto','small'):widthMm<=140?asset('vfd-medium','Variador médio','medium'):asset('vfd-large','Variador grande','large');
}
export function inferPanelType(line:BudgetItem):PanelComponentType{
 const text=fold([line.category,line.description].filter(Boolean).join(' '));
 if(/rele.{0,30}seguranca|safety relay|safety module|modulo.{0,20}seguranca/.test(text))return 'safety_relay';
 if(/variador|inversor de frequencia|frequency (drive|inverter)|variable frequency|\bvfd\b|servo drive|servodrive/.test(text))return 'vfd';
 if(/contactor|contator|contacteur/.test(text))return 'contactor';
 if(/\bborne[s]?\b|terminal block|feed.through terminal/.test(text))return 'terminal';
 if(/disjuntor|circuit breaker|\bmcb\b|\bmccb\b|\brcbo\b|\brcd\b/.test(text))return 'breaker';
 if(/fonte.{0,25}alimentacao|power supply|alimentador|fonte.{0,15}24\s*v/.test(text))return 'power_supply';
 if(/\bhmi\b|interface homem|operator panel|painel operador/.test(text))return 'hmi';
 if(/\bplc\b|automato|programmable logic/.test(text))return 'plc';
 if(/\brele\b|\brelay\b/.test(text))return 'relay';
 return 'other';
}
export function isPhysicalUnit(line:BudgetItem):boolean{
 return ['un','und','unidade','unidades','pc','pcs','ea','unit',''].includes(fold((line.unit??'').trim()))&&line.commercial_included!==false;
}
function zoneFor(type:PanelComponentType,mount:MountType,line:BudgetItem):PanelZone{
 if(mount==='door'||type==='hmi')return 'door';
 if(type==='vfd'||type==='contactor')return 'power';
 if(type==='breaker')return 'protection';
 if(type==='power_supply')return 'supply';
 if(type==='safety_relay'||type==='relay')return 'control';
 if(type==='plc')return 'automation';
 if(type==='terminal')return 'terminals';
 if(/switch|ethernet|comunicacao|network/.test(fold([line.category,line.description].join(' '))))return 'communication';
 return 'custom';
}
/** A BOM quantity is never edited. Equal distribution is only permitted for integral identical cabinets. */
export function physicalQuantity(line:BudgetItem,cabinets:number):number{
 if(!isPhysicalUnit(line)||!Number.isSafeInteger(cabinets)||cabinets<1||!Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity%cabinets!==0)return 0;
 return line.quantity/cabinets;
}
export function normalizePanelComponent(line:BudgetItem,cabinets:number,input:TechnicalInput):PanelComponent{
 if(!line.id)throw Error('Artigo sem identificação.');
 const type=input.type??inferPanelType(line);
 const measured=validSize(input.widthMm)&&validSize(input.heightMm)&&validSource(input.source);
 const widthMm=measured?input.widthMm:null,heightMm=measured?input.heightMm:null,depthMm=measured&&validSize(input.depthMm)?input.depthMm:null;
 const render=resolvePanelRender(type,widthMm);
 return {id:line.id,type,manufacturer:line.brand??'',reference:line.reference||line.code||'',description:line.description??'',widthMm,heightMm,depthMm,mountType:input.mountType,quantity:physicalQuantity(line,cabinets),commercialQuantity:line.quantity,renderKey:render.key,renderVariant:render.variant,source:measured?input.source.trim():'',zone:zoneFor(type,input.mountType,line)};
}
const zoneOrder:PanelZone[]=['protection','supply','power','control','automation','communication','custom','terminals','door'];
/** Group envelopes are stored using the existing schema; physical slots are a separate view.
 * No generated geometry asserts electrical compatibility or mounting clearance. */
export function buildPanelPlan(components:readonly PanelComponent[],options:PanelPlanOptions,newId:()=>string):PanelPlan{
 const {container,railHeightMm,ductWidthMm,gapMm,structureSource}=options,p=container.plate;
 if(!validSize(container.widthMm)||!validSize(container.heightMm)||!validSource(container.source)||!validSource(structureSource)||
 !validCoordinate(p.x)||!validCoordinate(p.y)||!validSize(p.width)||!validSize(p.height)||p.x+p.width>container.widthMm||p.y+p.height>container.heightMm||
 !validSize(railHeightMm)||!validSize(ductWidthMm)||!validCoordinate(gapMm))throw Error('Confirme medidas da caixa, chapa, carris, calhas e respetivas fontes.');
 const innerWidth=p.width-2*ductWidthMm-2*gapMm;
 if(innerWidth<=0||p.height<=2*gapMm+ductWidthMm)throw Error('A chapa não tem área útil com estas calhas e folgas.');
 if(new Set(components.map(c=>c.id)).size!==components.length)throw Error('Existem artigos duplicados na importação.');
 const items:PanelLayoutItem[]=[],unplaced:PanelPlan['unplaced']=[],zones:PanelPlan['zones']=[],structures:(Rail|Duct)[]=[],placements:PanelLayout['placements']={};
 const reject=(c:PanelComponent,reason:string)=>unplaced.push({id:c.id,reference:c.reference||c.description,reason});
 const source=structureSource.trim();
 const structure=(kind:'rail'|'duct',label:string,x:number,y:number,width:number,height:number)=>{
  if(structures.length>=100)throw Error('A proposta ultrapassa o limite de 100 carris/calhas.');
  structures.push({id:newId(),kind,label,x,y,width,height,source,verified:true});
 };
 structure('duct','Calha lateral esquerda',p.x,p.y,ductWidthMm,p.height);
 structure('duct','Calha lateral direita',p.x+p.width-ductWidthMm,p.y,ductWidthMm,p.height);
 const left=p.x+ductWidthMm+gapMm,bottom=p.y+p.height;
 let y=p.y+gapMm;
 const groups=new Map<PanelZone,PanelComponent[]>(zoneOrder.map(z=>[z,[]]));
 for(const c of components){
  if(!c.quantity){reject(c,'Quantidade por quadro não inteira ou artigo não físico.');continue;}
  if(c.quantity>5000||items.length+c.quantity>5000){reject(c,'Limite de 5000 unidades físicas.');continue;}
  if(c.widthMm===null||c.heightMm===null||!validSource(c.source)){reject(c,'Dimensões por confirmar.');continue;}
  if(c.mountType==='door'||c.mountType==='unknown'){reject(c,'Montagem na porta ou por confirmar: não posicionada na chapa.');continue;}
  groups.get(c.zone)?.push(c);
 }
 for(const zone of zoneOrder){
  const candidates=groups.get(zone)??[];if(!candidates.length)continue;
  const startY=y,zoneIds:string[]=[];
  // DIN and plate mount are intentionally placed in separate rows.
  for(const mount of ['din','plate'] as const){
   let row:PanelComponent[]=[],rowWidth=0,rowHeight=0;
   function flush(){
    if(!row.length)return;
    const h=Math.max(rowHeight,mount==='din'?railHeightMm:0);
    if(y+h+gapMm+ductWidthMm>bottom||items.length+row.reduce((n,c)=>n+c.quantity,0)>5000){
     for(const c of row)reject(c,'Sem espaço útil ou limite de unidades atingido.');
    }else{
     if(mount==='din')structure('rail','Carril DIN '+String(structures.filter(s=>s.kind==='rail').length+1),left,y+(h-railHeightMm)/2,innerWidth,railHeightMm);
     let x=left;
     for(const c of row){
      const w=c.widthMm!,height=c.heightMm!,width=w*c.quantity,top=y+(h-height)/2;
      placements[c.id]={x,y:top,width,height,source:c.source,verified:true};
      for(let ordinal=0;ordinal<c.quantity;ordinal++)items.push({id:c.id+':'+ordinal,lineId:c.id,ordinal,component:c,rect:{x:x+ordinal*w,y:top,width:w,height}});
      zoneIds.push(c.id);x+=width+gapMm;
     }
     y+=h+gapMm;structure('duct','Calha horizontal',left,y,innerWidth,ductWidthMm);y+=ductWidthMm+gapMm;
    }
    row=[];rowWidth=0;rowHeight=0;
   }
   for(const c of candidates.filter(c=>c.mountType===mount)){
    const w=c.widthMm!*c.quantity;
    if(w>innerWidth){reject(c,'O conjunto da linha excede a largura útil; divida a linha ou reveja a caixa.');continue;}
    if(row.length&&rowWidth+gapMm+w>innerWidth)flush();
    rowWidth+=w+(row.length?gapMm:0);rowHeight=Math.max(rowHeight,c.heightMm!);row.push(c);
   }
   flush();
  }
  if(zoneIds.length)zones.push({kind:zone,bounds:{x:left,y:startY,width:innerWidth,height:y-startY},lineIds:zoneIds});
 }
 return {container,layout:{schema:1,plate:{...p,source:container.source.trim(),verified:true},structures,placements},items,unplaced,zones};
}
/** The stored envelope belongs to a BOM line, not a financial or electrical calculation. */
export function placedUnitCount(line:BudgetItem,spec:PanelSpecification){const n=physicalQuantity(line,spec.quantity??1);return n>0&&n<=5000?n:1;}
