import {motion,useMotionValue,useReducedMotion,useSpring} from 'framer-motion';
import {ArrowUpRight,Check,Layers3} from 'lucide-react';
import {formatCurrency} from '../calc';
import {BrandMark} from './BrandMark';

type Document={ref:string;name:string;amount:number;company?:{name:string}|null};
/** An actual proposal shortcut; the empty illustration contains no invented business data. */
export function ProjectScene({document,onOpen,presentation=false}:{document?:Document;onOpen?:()=>void;presentation?:boolean}){
 const reduced=useReducedMotion(),x=useMotionValue(0),y=useMotionValue(0);
 const rotateX=useSpring(y,{stiffness:150,damping:24}),rotateY=useSpring(x,{stiffness:150,damping:24});
 const content=<><div className="project-paper-brand"><BrandMark className="project-paper-monogram"/><span>TERCIS <small>PROPOSTA COMERCIAL</small></span><ArrowUpRight size={18}/></div>
   <span className="project-paper-reference">{document?.ref||'DA REFERÊNCIA À PROPOSTA'}</span>
   <strong className="project-paper-title">{document?.name||'Tudo começa com uma boa ideia.'}</strong>
   <span className="project-paper-customer">{document?.company?.name||'Detalhes que fazem a diferença.'}</span>
   <div className="project-paper-lines" aria-hidden="true"><i/><i/><i/></div>
   <div className="project-paper-total"><span>{document?'VALOR DA PROPOSTA':'O PRÓXIMO PASSO'}<small>{document?'Conforme o documento':'Pensado ao pormenor'}</small></span><b>{document?formatCurrency(document.amount):<Check size={23}/>}</b></div>
  </>;
 return <div className={'project-scene'+(presentation?' is-presentation':'')}
  onPointerMove={event=>{if(reduced||event.pointerType!=='mouse')return;const rect=event.currentTarget.getBoundingClientRect();x.set(((event.clientX-rect.left)/rect.width-.5)*9);y.set(-((event.clientY-rect.top)/rect.height-.5)*7);}}
  onPointerLeave={()=>{x.set(0);y.set(0);}}>
  <svg className="project-orbit" viewBox="0 0 600 450" fill="none" aria-hidden="true"><ellipse cx="300" cy="228" rx="250" ry="140" transform="rotate(-25 300 228)"/><ellipse cx="300" cy="228" rx="185" ry="210" transform="rotate(38 300 228)"/><circle cx="513" cy="146" r="5"/><path d="M45 349h49m-24-24v49M461 346h31m-15-15v31"/></svg>
  <motion.div className="project-assembly" style={reduced?undefined:{rotateX,rotateY}}>
   <div className="project-drawing project-drawing-back" aria-hidden="true"><span>01 / ESTUDO TÉCNICO</span><svg viewBox="0 0 300 150" fill="none"><path d="M25 35h250M52 35v35m65-35v35m65-35v35m65-35v35M52 90v40m65-40v40m65-40v40m65-40v40M35 70h34v20H35zM100 70h34v20h-34zM165 70h34v20h-34zM230 70h34v20h-34zM25 130h250"/><circle cx="52" cy="16" r="5"/><circle cx="117" cy="16" r="5"/><circle cx="182" cy="16" r="5"/><circle cx="247" cy="16" r="5"/></svg><span>DESENHAR / CONFIGURAR / ORÇAMENTAR</span></div>
   <div className="project-drawing project-drawing-middle" aria-hidden="true"><span><Layers3 size={14}/> 02 / COMPOSIÇÃO</span><div className="project-parts"><i/><i/><i/></div><span>Uma proposta. Todos os detalhes.</span></div>
   {document&&onOpen?<motion.button type="button" className="project-paper" aria-label={'Abrir documento em destaque '+document.ref} onClick={onOpen} whileHover={reduced?undefined:{y:-6,rotate:0}} whileTap={reduced?undefined:{scale:.985}}>{content}</motion.button>:<div className="project-paper" aria-hidden="true">{content}</div>}
  </motion.div>
 </div>;
}
