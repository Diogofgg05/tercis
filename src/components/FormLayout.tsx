import {Children,cloneElement,isValidElement,useId} from 'react';
import type { ReactNode } from 'react';
import {PremiumSelect} from './PremiumSelect';
import {Input,Textarea,Checkbox,Radio,FileInput} from './Input';
import {AlertCircle} from 'lucide-react';

export function FormSection({
  title, description, children,className='',
}: { title: string; description?: string; children: ReactNode;className?:string }) {
  return <section className={`tercis-form-section ${className}`}>
    <div className="mb-3">
      <h3 className="text-[13px] font-bold tracking-tight text-ink">{title}</h3>
      {description && <p className="text-[11px] leading-5 text-muted mt-1">{description}</p>}
    </div>
    {children}
  </section>;
}

export function FormGrid({children,className=''}: {children: ReactNode;className?:string}) {
  return <div className={`tercis-form-grid ${className}`}>{children}</div>;
}

export function FormField({
  label, hint, required, wide, size='md', children,className='',error,success,field,
}: {label: string; hint?: string; required?: boolean; wide?: boolean; size?:'xs'|'sm'|'md'|'lg'|'full'; children: ReactNode;className?:string;error?:string;success?:string;field?:string}) {
  const errorId=useId();
  const labelId=useId();
  const hintId=useId();
  const successId=useId();
  return <label data-validation-field={field} data-field-size={wide?'full':size} data-state={error?'error':success?'success':undefined} className={`tercis-form-field ${className}`}>
    <span id={labelId} className="tercis-form-label">{label}{required && <span className="ml-1 text-primary" aria-hidden="true">*</span>}</span>
    {Children.map(children,child=>{
      if(!isValidElement(child)||![PremiumSelect,Input,Textarea,Checkbox,Radio,FileInput].some(component=>child.type===component)&&(typeof child.type!=='string'||!['input','select','textarea'].includes(child.type)))return child;
      const control=child as React.ReactElement<{'aria-label'?:string;'aria-labelledby'?:string;'aria-invalid'?:boolean;'aria-describedby'?:string}>;
      return cloneElement(control,{
        ...(!control.props['aria-label']&&!control.props['aria-labelledby']?{'aria-labelledby':labelId}:{}),
        ...(error?{'aria-invalid':true}:{}),
        'aria-describedby':[control.props['aria-describedby'],error&&errorId,!error&&success&&successId,hint&&hintId].filter(Boolean).join(' ')||undefined,
      });
    })}
    {error&&<span id={errorId} role="alert" className="tercis-field-message"><AlertCircle size={14} aria-hidden="true"/>{error}</span>}
    {!error&&success&&<span id={successId} role="status" className="tercis-field-success">{success}</span>}
    {hint && <span id={hintId} className="tercis-form-hint">{hint}</span>}
  </label>;
}
