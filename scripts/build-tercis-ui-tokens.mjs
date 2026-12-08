import {readFile,writeFile} from 'node:fs/promises';
const tokens=JSON.parse(await readFile('src/design/tercis-ui.tokens.json','utf8'));
export function contrast(a,b){
 const luminance=hex=>{const parts=hex.replace('#','').match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return parts[0]*.2126+parts[1]*.7152+parts[2]*.0722;};
 const values=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (values[0]+.05)/(values[1]+.05);
}
for(const pair of tokens.contrast){const value=contrast(tokens.color[pair.foreground],tokens.color[pair.background]);if(value<pair.minimum)throw Error(`TERCIS UI contrast: ${pair.foreground}/${pair.background} ${value.toFixed(2)} < ${pair.minimum}`);}
const lines=['/* Generated from tercis-ui.tokens.json. Run npm run ui:tokens. */',':root {','  color-scheme:light;'];
const prefixes={color:'color',font:'font',fontSize:'font-size',fontWeight:'font-weight',lineHeight:'line-height',space:'space',radius:'radius',height:'height',width:'width',borderWidth:'border-width',shadow:'shadow',duration:'duration',easing:'ease',breakpoint:'breakpoint',zIndex:'z',opacity:'opacity',density:'density'};
for(const [group,prefix] of Object.entries(prefixes))for(const [name,value] of Object.entries(tokens[group]??{})){
 const suffix=['fontSize','space','radius','height','width','borderWidth','breakpoint','density'].includes(group)?'px':group==='duration'?'ms':'';
 lines.push(`  --tc-${prefix}-${name}:${value}${suffix};`);
 if(group==='color'&&/^#[a-f0-9]{6}$/i.test(value))lines.push(`  --tc-color-${name}-rgb:${value.slice(1).match(/../g).map(n=>parseInt(n,16)).join(' ')};`);
}
const aliases={
 'studio-font':'font-sans','studio-mono':'font-mono','studio-ink':'color-ink','studio-muted':'color-muted','studio-subtle':'color-subtle','studio-canvas':'color-canvas','studio-surface':'color-surface','studio-soft':'color-surface-subtle','studio-line':'color-border','studio-brand':'color-primary','studio-brand-hover':'color-primary-hover','studio-brand-soft':'color-selected-soft','studio-accent':'color-accent','studio-night':'color-primary','studio-night-deep':'color-inverse','studio-on-night':'color-on-primary','studio-mineral':'color-secondary','studio-mineral-soft':'color-selected-soft','studio-amber':'color-warning-ink','studio-amber-soft':'color-warning-soft','studio-danger':'color-danger-ink','studio-danger-soft':'color-danger-soft',
 'studio-content-gap':'space-4','studio-panel-space':'space-4','studio-radius-sm':'radius-md','studio-radius':'radius-lg','studio-radius-lg':'radius-xl','studio-shadow-sm':'shadow-sm','studio-shadow':'shadow-md','studio-shadow-dialog':'shadow-lg','studio-fast':'duration-fast','studio-normal':'duration-normal','studio-slow':'duration-slow','studio-ease':'ease-standard','studio-spring':'ease-enter',
 'ui-primary':'color-primary','ui-primary-hover':'color-primary-hover','ui-secondary':'color-secondary','ui-accent':'color-accent','ui-success':'color-success','ui-warning':'color-warning-ink','ui-danger':'color-danger-ink','ui-info':'color-info','ui-neutral':'color-muted','ui-background':'color-canvas','ui-surface':'color-surface','ui-surface-raised':'color-surface','ui-surface-subtle':'color-surface-subtle','ui-border':'color-border','ui-ink':'color-ink','ui-muted':'color-muted','ui-radius-sm':'radius-sm','ui-radius-md':'radius-md','ui-radius-lg':'radius-lg','ui-radius-xl':'radius-xl','ui-shadow-sm':'shadow-sm','ui-shadow-md':'shadow-md','ui-shadow-lg':'shadow-lg','ui-surface-sage':'color-selected-soft','ui-surface-sand':'color-warning-soft','ui-surface-blue':'color-surface-subtle','ui-surface-ink':'color-inverse',
 'tc-blue':'color-primary','tc-canvas':'color-canvas','tc-line':'color-border','tc-text':'color-ink','tc-muted':'color-muted','tercis-focus-ring':'color-primary','tc-control-height':'height-control-lg','tc-control-radius':'radius-md','ui-field-xs':'width-field-xs','ui-field-sm':'width-field-sm','ui-field-md':'width-field-md','ui-field-lg':'width-field-lg'
};
for(const n of Object.keys(tokens.space)){aliases['studio-space-'+n]='space-'+n;aliases['ui-space-'+n]='space-'+n;}
for(const [name,target] of Object.entries(aliases))lines.push(`  --${name}:var(--tc-${target});`);
lines.push('  --studio-space-10:calc(var(--tc-space-5)*2);','  --ui-focus-shadow:0 0 0 var(--tc-border-width-focus) var(--tc-color-surface),0 0 0 var(--tc-space-1) rgb(var(--tc-color-primary-rgb) / .3);','}');
lines.push(':root.tercis-compact { --tc-control-height:var(--tc-height-control-md);--studio-content-gap:var(--tc-space-3);--studio-panel-space:var(--tc-space-4); }','@media(prefers-reduced-motion:reduce) { :root { --tc-duration-fast:0ms;--tc-duration-normal:0ms;--tc-duration-slow:0ms; } }','');
const css=lines.join('\n'),target='src/design/tercis-ui.tokens.css';
if(process.argv.includes('--check')){if(await readFile(target,'utf8')!==css)throw Error('Generated TERCIS UI tokens are outdated. Run npm run ui:tokens.');}
else await writeFile(target,css);
console.log(`TERCIS UI: ${Object.keys(tokens.color).length} semantic colors; ${tokens.contrast.length} contrast pairs passed.`);
