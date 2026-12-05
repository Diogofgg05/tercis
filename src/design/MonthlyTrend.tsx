import {useId} from 'react';
import {motion,useReducedMotion} from 'framer-motion';
import {formatCurrency} from '../calc';
import {studioMotion} from './motionTokens';
import {uiDuration} from './tercis-ui';

type Month={key:string;count:number;value:number};
/** Exact values remain on keyboard-accessible month buttons; the plot uses only server data. */
export function MonthlyTrend({months,metric,onSelect}:{months:Month[];metric:'value'|'count';onSelect:(month:Month)=>void}){
 const id=useId().replace(/:/g,''),reduced=useReducedMotion();
 const max=Math.max(1,...months.map(month=>month[metric]));
 const points=months.map((month,index)=>({x:(index+.5)*600/Math.max(1,months.length),y:160-month[metric]/max*140}));
 const line=points.map((point,index)=>(index?'L':'M')+point.x.toFixed(2)+','+point.y.toFixed(2)).join(' ');
 const area=points.length?line+' L'+points[points.length-1].x.toFixed(2)+',164 L'+points[0].x.toFixed(2)+',164 Z':'';
 return <div className="report-trend" style={{minWidth:Math.max(260,months.length*46)}}>
  <div className="report-trend-axis" aria-hidden="true"><span>{metric==='value'?formatCurrency(max):max+' orçamentos'}</span><span>0{metric==='value'?' €':''}</span></div>
  <div className="report-trend-surface">
   <svg viewBox="0 0 600 175" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id={'trend-'+id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--tc-color-primary)" stopOpacity=".22"/><stop offset="100%" stopColor="var(--tc-color-primary)" stopOpacity=".015"/></linearGradient></defs><path className="report-trend-grid" d="M0 20H600M0 90H600M0 160H600"/>
    <motion.path d={area} fill={'url(#trend-'+id+')'} initial={reduced?false:{opacity:0}} whileInView={{opacity:1}} viewport={{once:true}} transition={{duration:reduced?0:uiDuration.normal}}/>
    <motion.path d={line} className="report-trend-line" initial={reduced?false:{pathLength:0}} whileInView={{pathLength:1}} viewport={{once:true}} transition={reduced?{duration:0}:{duration:uiDuration.slow,ease:studioMotion.ease}}/>
   </svg>
   <div className="report-trend-months" style={{gridTemplateColumns:'repeat('+months.length+',minmax(0,1fr))'}}>{months.map((month,index)=><button type="button" className="report-month-button" key={month.key} aria-label={'Ver documentos de '+month.key+' · '+(metric==='value'?formatCurrency(month.value):month.count+' orçamentos')} title={month.key+' · '+formatCurrency(month.value)} onClick={()=>onSelect(month)}>
    <span className="report-trend-point" style={{top:points[index].y}} aria-hidden="true"/><span className="report-trend-tooltip" aria-hidden="true">{metric==='value'?formatCurrency(month.value):month.count+' orçamentos'}</span><small>{new Date(month.key+'-15T12:00:00Z').toLocaleDateString('pt-PT',{month:'short',year:'2-digit'})}</small>
   </button>)}</div>
  </div>
 </div>;
}
