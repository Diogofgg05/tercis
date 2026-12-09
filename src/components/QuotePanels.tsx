import {Input} from './Input';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {AnimatePresence,motion,useReducedMotion} from 'framer-motion';
import {Box,Check,ChevronLeft,ChevronRight,Hash,Layers,Plus,Trash2} from 'lucide-react';
import type {KeyboardEvent} from 'react';
import type {BudgetPanel,PanelSpecification} from '../types';
import {panelIssues} from '../lib/budgetPanels';
import {FormField} from './FormLayout';
import {panelStates} from '../quotation/panelLayout';

interface Props {
  panels:BudgetPanel[];
  onChange:(panels:BudgetPanel[])=>void;
  submission?:boolean;
  readOnly?:boolean;
  selectedId?:string;
  onSelect?:(id:string)=>void;
  onOpenDesigner?:(id:string)=>void;
  specs?:Record<string,PanelSpecification>;
}

export function QuotePanels({panels,onChange,submission=false,readOnly=false,selectedId,onSelect,onOpenDesigner,specs={}}:Props){
  const reduced=useReducedMotion();
  const trackRef=useRef<HTMLDivElement>(null);
  const addedPanelRef=useRef<string|null>(null);
  const instructionsId=useId();
  const [notice,setNotice]=useState('');
  const [navigation,setNavigation]=useState({previous:false,next:false});
  const issues=panelIssues(panels,submission);

  const updateNavigation=useCallback(()=>{
    const track=trackRef.current;
    if(!track)return;
    const previous=track.scrollLeft>2;
    const next=track.scrollWidth-track.clientWidth-track.scrollLeft>2;
    setNavigation(current=>current.previous===previous&&current.next===next?current:{previous,next});
  },[]);

  useEffect(()=>{
    const track=trackRef.current;
    if(!track)return;
    const resize=new ResizeObserver(updateNavigation);
    resize.observe(track);
    const frame=requestAnimationFrame(()=>{
      const added=Array.from(track.children).find(child=>(child as HTMLElement).dataset.panelId===addedPanelRef.current) as HTMLElement|undefined;
      if(added){
        track.scrollTo({left:added.offsetLeft,behavior:reduced?'instant':'smooth'});
        addedPanelRef.current=null;
      }
      updateNavigation();
    });
    return ()=>{resize.disconnect();cancelAnimationFrame(frame);};
  },[panels.length,reduced,updateNavigation]);

  function add(count=1){
    if(readOnly||panels.length+count>100)return;
    const names=new Set(panels.map(panel=>panel.name.trim()));
    let number=panels.length+1;
    const added=Array.from({length:count},()=>{
      while(names.has('Quadro '+number))number++;
      const name='Quadro '+number++;
      names.add(name);
      return {id:crypto.randomUUID(),name,serial_number:''};
    });
    addedPanelRef.current=added[0].id;
    onChange([...panels,...added]);
    onSelect?.(added[0].id);
    setNotice(count===1?'Quadro adicionado.':count+' quadros adicionados.');
  }

  function update(id:string,field:'name'|'serial_number',value:string){
    if(!readOnly)onChange(panels.map(panel=>panel.id===id?{...panel,[field]:value}:panel));
  }

  function move(direction:number){
    const track=trackRef.current;
    const card=track?.querySelector<HTMLElement>('.quote-panel-card');
    if(!track||!card)return;
    const gap=parseFloat(getComputedStyle(track).columnGap)||0;
    track.scrollBy({left:direction*(card.offsetWidth+gap),behavior:reduced?'instant':'smooth'});
  }
  function reorder(index:number,direction:number){
    const target=index+direction;if(readOnly||target<0||target>=panels.length)return;
    const next=[...panels];[next[index],next[target]]=[next[target],next[index]];onChange(next);
  }

  function onTrackKey(event:KeyboardEvent<HTMLDivElement>){
    // Arrow keys inside an input keep their normal text-editing behaviour.
    if(event.target!==event.currentTarget)return;
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();move(event.key==='ArrowLeft'?-1:1);
    }else if(event.key==='Home'||event.key==='End'){
      event.preventDefault();
      event.currentTarget.scrollTo({left:event.key==='Home'?0:event.currentTarget.scrollWidth,behavior:reduced?'instant':'smooth'});
    }
  }

  return <section className="quote-editor-card quote-panels" aria-label="Quadros e números de série">
    <header className="quote-panels-heading">
      <div className="quote-panels-title">
        <span aria-hidden="true"><Layers size={20}/></span>
        <div><h2>Quadros e números de série</h2><p>Cada quadro, uma identificação única.</p></div>
      </div>
      <span className="quote-panels-count">{panels.length} {panels.length===1?'quadro':'quadros'}</span>
    </header>

    {!panels.length&&<div className="quote-panels-empty">
      <span className="quote-panels-empty-icon" aria-hidden="true"><Hash size={25}/></span>
      <strong>Quantos quadros inclui esta proposta?</strong>
      <p>Comece com um conjunto ou adicione um de cada vez.</p>
      <div><button type="button" disabled={readOnly} className="quote-panel-add" onClick={()=>add()}><Plus size={15}/> Adicionar quadro</button><button type="button" disabled={readOnly} onClick={()=>add(3)}>3 quadros</button><button type="button" disabled={readOnly} onClick={()=>add(4)}>4 quadros</button></div>
    </div>}

    {panels.length>0&&<div ref={trackRef} className="quote-panels-track" role="region" aria-roledescription="carrossel"
      aria-label="Percorrer quadros" aria-describedby={instructionsId} tabIndex={0} onKeyDown={onTrackKey} onScroll={updateNavigation}>
      <AnimatePresence initial={false} mode="popLayout" onExitComplete={updateNavigation}>
        {panels.map((panel,index)=>{
          const errors=issues.filter(issue=>issue.id===panel.id);
          const nameError=errors.find(issue=>issue.message.includes('designação'));
          const serialError=errors.find(issue=>issue!==nameError);
          const ready=Boolean(panel.serial_number.trim())&&!errors.length;
          return <motion.div key={panel.id} layout={reduced?false:'position'}
            initial={reduced?false:{opacity:0,x:18,scale:.98}} animate={{opacity:1,x:0,scale:1}}
            exit={{opacity:0,scale:reduced?1:.96}} transition={{duration:reduced?0:.2}}
            className="quote-panel-card" data-panel-id={panel.id} data-validation-field={'panel-'+panel.id}
            role="group" aria-label={'Quadro '+(index+1)+' de '+panels.length}>
            <div className="quote-panel-card-top">
              <div className="quote-panel-number"><span>{String(index+1).padStart(2,'0')}</span><strong>QUADRO</strong></div>
              <button type="button" disabled={readOnly||index===0} aria-label={'Mover '+panel.name+' antes'} onClick={()=>reorder(index,-1)}><ChevronLeft size={15}/></button>
              <button type="button" disabled={readOnly||index===panels.length-1} aria-label={'Mover '+panel.name+' depois'} onClick={()=>reorder(index,1)}><ChevronRight size={15}/></button>
              <button type="button" disabled={readOnly} title="Remove a identificação do quadro; os artigos permanecem na proposta." aria-label={'Remover '+panel.name} onClick={()=>{
                onChange(panels.filter(current=>current.id!==panel.id));setNotice('Quadro removido.');
              }}><Trash2 size={15}/></button>
            </div>
            <FormField label={'Designação do quadro '+(index+1)} error={nameError?.message}>
              <Input disabled={readOnly} className="tercis-input" maxLength={120} value={panel.name} onChange={event=>update(panel.id,'name',event.target.value)}/>
            </FormField>
            <FormField label={'Número de série do quadro '+(index+1)} error={serialError?.message}>
              <Input disabled={readOnly} className="tercis-input quote-panel-serial" maxLength={120} placeholder="Ex.: QD-2026-001" value={panel.serial_number}
                onChange={event=>update(panel.id,'serial_number',event.target.value)}/>
            </FormField>
            <span className={'quote-panel-ready '+(ready?'is-ready':errors.length?'has-error':'')}>
              {ready?<Check size={12} aria-hidden="true"/>:<span aria-hidden="true"/>}
              {ready?'Identificado':errors.length?'Rever identificação':'Série por preencher'}
            </span>
            {onSelect&&<><small className="qs-panel-card-meta">{specs[panel.id]?.reference||'Referência por definir'} · {specs[panel.id]?.quantity??1} un. · {specs[panel.id]?.type||'Tipo por definir'}</small><span className="panel-card-state">{panelStates[specs[panel.id]?.state??'planning']}</span><button type="button" className="tercis-button tercis-button-neutral" aria-pressed={selectedId===panel.id} onClick={()=>onSelect(panel.id)}>Configurar {panel.name}</button></>}
            {onOpenDesigner&&<button type="button" className="tercis-button tercis-button-primary" aria-label={'Montar '+panel.name+' em 3D'} onClick={()=>onOpenDesigner(panel.id)}><Box size={16}/> Montar em 3D</button>}
          </motion.div>;
        })}
      </AnimatePresence>
    </div>}

    {panels.length>0&&<footer className="quote-panels-footer">
      <button type="button" className="tercis-button tercis-button-neutral quote-panel-add" disabled={readOnly||panels.length>=100} onClick={()=>add()}>
        <Plus size={15}/> Adicionar quadro
      </button>
      {panels.length>0&&<div className="quote-panels-navigation">
        <span id={instructionsId}>{navigation.previous||navigation.next?'Deslize para ver mais':'Todos os quadros visíveis'}</span>
        <button type="button" aria-label="Quadro anterior" disabled={!navigation.previous} onClick={()=>move(-1)}><ChevronLeft size={17}/></button>
        <button type="button" aria-label="Quadro seguinte" disabled={!navigation.next} onClick={()=>move(1)}><ChevronRight size={17}/></button>
      </div>}
    </footer>}
    <span className="sr-only" role="status">{notice}</span>
  </section>;
}

export function QuotePanelsDetails({panels=[]}:{panels?:BudgetPanel[]}){
  if(!panels.length)return null;
  return <section className="tercis-card p-4" aria-label="Quadros incluídos">
    <h2 className="tercis-card-title">Quadros incluídos · {panels.length}</h2>
    <dl className="quote-panels-details">{panels.map(panel=><div key={panel.id}><dt>{panel.name}</dt><dd>{panel.serial_number||'Série por atribuir'}</dd></div>)}</dl>
  </section>;
}
