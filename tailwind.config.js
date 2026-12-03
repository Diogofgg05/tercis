import {readFileSync} from 'node:fs';
import defaultTheme from 'tailwindcss/defaultTheme.js';
const tokens=JSON.parse(readFileSync(new URL('./src/design/tercis-ui.tokens.json',import.meta.url),'utf8'));
const colors=Object.fromEntries(Object.keys(tokens.color).map(name=>[name,name==='transparent'?'transparent':`rgb(var(--tc-color-${name}-rgb) / <alpha-value>)`]));
const scale=Object.entries(tokens.space);
const spacing=Object.fromEntries(Object.entries(defaultTheme.spacing).map(([name,value])=>{
 if(name==='px')return [name,'var(--tc-border-width-default)'];
 const px=parseFloat(value)*16;if(!Number.isFinite(px)||px===0)return [name,value];
 if(px>32)return [name,`calc(var(--tc-space-1) * ${px/4})`];
 const nearest=scale.reduce((a,b)=>Math.abs(a[1]-px)<=Math.abs(b[1]-px)?a:b);return [name,`var(--tc-space-${nearest[0]})`];
}));
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors,
      spacing,
      fontFamily: {
        sans: ['var(--tc-font-sans)'],
        mono: ['var(--tc-font-mono)'],
      },
      fontSize:{xs:['var(--tc-font-size-sm)','var(--tc-line-height-body)'],sm:['var(--tc-font-size-base)','var(--tc-line-height-body)'],base:['var(--tc-font-size-md)','var(--tc-line-height-body)'],lg:['var(--tc-font-size-lg)','var(--tc-line-height-compact)'],xl:['var(--tc-font-size-2xl)','var(--tc-line-height-heading)'],'2xl':['var(--tc-font-size-3xl)','var(--tc-line-height-heading)'],'3xl':['var(--tc-font-size-4xl)','var(--tc-line-height-heading)'],'4xl':['var(--tc-font-size-5xl)','var(--tc-line-height-heading)']},
      borderRadius:{sm:'var(--tc-radius-sm)',DEFAULT:'var(--tc-radius-md)',md:'var(--tc-radius-md)',lg:'var(--tc-radius-lg)',xl:'var(--tc-radius-xl)','2xl':'var(--tc-radius-xl)',full:'var(--tc-radius-full)'},
      boxShadow:{sm:'var(--tc-shadow-sm)',DEFAULT:'var(--tc-shadow-sm)',md:'var(--tc-shadow-md)',lg:'var(--tc-shadow-lg)',xl:'var(--tc-shadow-lg)'},
    },
  },
  plugins: [],
};
