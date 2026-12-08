import type {HTMLAttributes,ReactNode} from 'react';
export type CardSize='compact'|'small'|'medium'|'large'|'featured';
export interface BaseCardProps extends HTMLAttributes<HTMLElement>{title?:string;description?:string;icon?:ReactNode;actions?:ReactNode;footer?:ReactNode;size?:CardSize;category?:string;loading?:boolean}
export function BaseCard({title,description,icon,actions,footer,size='medium',category='base',loading=false,className='',children,...props}:BaseCardProps){
 return <section {...props} className={'tc-card '+className} data-size={size} data-category={category} aria-busy={loading||undefined}>
  {(title||actions)&&<header className="tc-card-header">{icon&&<span className="tc-card-icon" aria-hidden="true">{icon}</span>}<div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{actions&&<div className="tc-card-actions">{actions}</div>}</header>}
  <div className="tc-card-body">{children}</div>{footer&&<footer className="tc-card-footer">{footer}</footer>}
 </section>;
}
export function CardGrid({children,className='',...props}:HTMLAttributes<HTMLDivElement>){return <div {...props} className={'tc-card-grid '+className}>{children}</div>;}
export function MetricCard({value,label,detail,title,...props}:BaseCardProps & {value:ReactNode;label:string;detail?:ReactNode}){const font=typeof value==='string'?`clamp(14px,calc(100cqi / ${Math.max(9,value.length*.6)}),24px)`:undefined;return <BaseCard {...props} aria-label={title??label} category="metric" size={props.size??'compact'}><span className="tc-metric-label">{label}</span><strong className="tc-metric-value" style={{fontSize:font}}>{value}</strong>{detail&&<div className="tc-metric-detail">{detail}</div>}</BaseCard>;}
export const StatCard=MetricCard;
export function CustomerCard(props:BaseCardProps){return <BaseCard {...props} category="customer"/>;}
export function QuoteCard(props:BaseCardProps){return <BaseCard {...props} category="quote"/>;}
export function ProductCard(props:BaseCardProps){return <BaseCard {...props} category="product"/>;}
export function ActivityCard(props:BaseCardProps){return <BaseCard {...props} category="activity"/>;}
export function AnalyticsCard(props:BaseCardProps){return <BaseCard {...props} category="analytics"/>;}
export function ActionCard(props:BaseCardProps){return <BaseCard {...props} category="action"/>;}
export function SettingsCard(props:BaseCardProps){return <BaseCard {...props} category="settings"/>;}
export function NotificationCard(props:BaseCardProps){return <BaseCard {...props} category="notification" size={props.size??'compact'}/>;}
export function EmptyStateCard(props:BaseCardProps){return <BaseCard {...props} category="empty" size={props.size??'compact'}/>;}
export function SkeletonCard({category='base',...props}:BaseCardProps){return <BaseCard {...props} category={category} loading><span className="tc-skeleton-line"/><span className="tc-skeleton-line"/><span className="tc-skeleton-line"/></BaseCard>;}
