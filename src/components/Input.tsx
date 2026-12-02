import {forwardRef} from 'react';
import type {InputHTMLAttributes,TextareaHTMLAttributes} from 'react';
import {DateInput} from './fields/DateInput';

type InputProps=InputHTMLAttributes<HTMLInputElement>&{bare?:boolean};
/** Native semantics and events; one entry point for every editable field. */
export const Input=forwardRef<HTMLInputElement,InputProps>(function Input({bare=false,className='',type='text',...props},ref){
 const fieldClass=`tercis-control ${bare?'is-bare':'tercis-input'} ${className}`;
 if(type==='date')return <DateInput {...props} ref={ref} className={fieldClass}/>;
 return <input {...props} ref={ref} type={type} className={fieldClass} data-control-kind={props.inputMode==='decimal'?'decimal':type}/>;
});

export const Textarea=forwardRef<HTMLTextAreaElement,TextareaHTMLAttributes<HTMLTextAreaElement>&{bare?:boolean}>(function Textarea({bare=false,className='',...props},ref){
 return <textarea {...props} ref={ref} className={`tercis-control ${bare?'is-bare':'tercis-input'} ${className}`} data-control-kind="multiline"/>;
});

export const Checkbox=forwardRef<HTMLInputElement,InputHTMLAttributes<HTMLInputElement>>(function Checkbox({className='',...props},ref){
 return <input {...props} type="checkbox" ref={ref} className={'tercis-checkbox '+className}/>;
});
export const Radio=forwardRef<HTMLInputElement,InputHTMLAttributes<HTMLInputElement>>(function Radio({className='',...props},ref){
 return <input {...props} type="radio" ref={ref} className={'tercis-radio '+className}/>;
});
export const FileInput=forwardRef<HTMLInputElement,InputHTMLAttributes<HTMLInputElement>>(function FileInput({className='',...props},ref){
 return <input {...props} type="file" ref={ref} className={'tercis-file-native '+className}/>;
});
