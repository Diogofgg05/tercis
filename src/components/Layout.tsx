import type {HTMLAttributes} from 'react';
type Props=HTMLAttributes<HTMLElement>;
export function PageContainer({className='',...props}:Props){return <main {...props} className={'tc-page-container '+className}/>;}
export function PageHeader({className='',...props}:Props){return <header {...props} className={'tc-page-header '+className}/>;}
export function PageToolbar({className='',...props}:HTMLAttributes<HTMLDivElement>){return <div {...props} className={'tc-page-toolbar '+className}/>;}
export function SectionHeader({className='',...props}:Props){return <header {...props} className={'tc-section-header '+className}/>;}
export function ResponsiveGrid({className='',...props}:HTMLAttributes<HTMLDivElement>){return <div {...props} className={'tc-responsive-grid '+className}/>;}
export function ContentSection({className='',...props}:Props){return <section {...props} className={'tc-content-section '+className}/>;}
export function SplitView({className='',...props}:HTMLAttributes<HTMLDivElement>){return <div {...props} className={'tc-split-view '+className}/>;}
export function DetailPanel({className='',...props}:Props){return <aside {...props} className={'tc-detail-panel '+className}/>;}
export function StickyActions({className='',...props}:HTMLAttributes<HTMLDivElement>){return <div {...props} className={'tc-sticky-actions '+className}/>;}
