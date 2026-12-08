import {forwardRef} from 'react';
import type {ButtonHTMLAttributes} from 'react';
import {Loader2} from 'lucide-react';

type Props=ButtonHTMLAttributes<HTMLButtonElement>&{variant?:'primary'|'secondary'|'outline'|'ghost'|'subtle'|'destructive';size?:'sm'|'md'|'icon';busy?:boolean};
const variants={primary:'primary',secondary:'neutral',outline:'neutral',ghost:'ghost',subtle:'subtle',destructive:'destructive'};
export const Button=forwardRef<HTMLButtonElement,Props>(function Button({variant='secondary',size='md',busy=false,disabled,className='',children,type='button',...props},ref){
 return <button {...props} ref={ref} type={type} disabled={disabled||busy} aria-busy={busy||undefined} data-button-size={size} className={`tercis-button tercis-button-${variants[variant]} ${className}`}>
  {busy&&<Loader2 size={16} className="animate-spin" aria-hidden="true"/>}{children}
 </button>;
});
