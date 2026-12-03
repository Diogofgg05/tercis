import * as Menu from '@radix-ui/react-dropdown-menu';
import {MoreHorizontal} from 'lucide-react';
import type {ReactNode} from 'react';
import {IconButton} from './IconButton';

export type QuoteAction={label:string;icon:ReactNode;onSelect:()=>void;danger?:boolean;disabled?:boolean};

/** TERCIS UI: portalled, collision-aware actions with managed keyboard focus. */
export function QuoteActionsMenu({reference,actions}:{reference:string;actions:QuoteAction[]}){
  if(!actions.length)return null;
  return <Menu.Root modal={false}>
    <Menu.Trigger asChild><IconButton className="quote-icon-button" label={'Mais ações de '+reference} tooltip="Mais ações"><MoreHorizontal size={19}/></IconButton></Menu.Trigger>
    <Menu.Portal><Menu.Content className="quote-actions-popover tercis-action-menu" align="end" sideOffset={6} collisionPadding={12} loop aria-labelledby={undefined} aria-label={'Ações de '+reference}>
      {actions.map(action=><Menu.Item key={action.label} disabled={action.disabled} className={action.danger?'is-danger':undefined} aria-label={action.label+' '+reference} onSelect={action.onSelect}>{action.icon}<span>{action.label}</span></Menu.Item>)}
    </Menu.Content></Menu.Portal>
  </Menu.Root>;
}
