/** Shared loading shape; skeleton content never becomes an extra accessible label. */
export function Skeleton({className=''}:{className?:string}){return <span aria-hidden="true" className={'tercis-skeleton '+className}/>;}

export function LoadingState({label,variant='list',rows=3}:{label:string;variant?:'list'|'cards'|'metrics';rows?:number}){
 return <div role="status" aria-label={label} className={'tercis-loading-state is-'+variant}>
  <p>{label}</p><div className="tercis-loading-shapes" aria-hidden="true">{Array.from({length:rows},(_,index)=><div className="tercis-loading-item" key={index}><Skeleton className="loading-avatar"/><div><Skeleton/><Skeleton/></div><Skeleton className="loading-value"/></div>)}</div>
 </div>;
}
