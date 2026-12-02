import {forwardRef} from 'react';
import type {InputHTMLAttributes} from 'react';

/** Native form and keyboard behavior, with explicit switch semantics. */
export const Switch=forwardRef<HTMLInputElement,Omit<InputHTMLAttributes<HTMLInputElement>,'type'|'role'>>(function Switch({className='',...props},ref){
 return <input {...props} ref={ref} type="checkbox" role="switch" className={'tercis-switch '+className}/>;
});
