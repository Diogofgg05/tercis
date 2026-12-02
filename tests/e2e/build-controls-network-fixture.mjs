import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
import {fixtureStyles} from './fixtures/fixture-styles.mjs';
const out='.tools.local/controls-network';await mkdir(out,{recursive:true});
await build({stdin:{contents:"import React from 'react';import {createRoot} from 'react-dom/client';import {ControlStates} from './tests/e2e/fixtures/control-states';createRoot(document.getElementById('root')).render(<ControlStates/>);",resolveDir:process.cwd(),loader:'tsx',sourcefile:'controls.tsx'},bundle:true,splitting:true,format:'esm',platform:'browser',outdir:out,entryNames:'controls',chunkNames:'[name]-[hash]',jsx:'automatic',logLevel:'silent'});
await writeFile(out+'/index.html','<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tercis — control loading QA</title><style>'+await fixtureStyles()+'</style><div id="root"></div><script type="module" src="controls.js"></script></html>');
console.log('Split control fixture: '+out+'/index.html');
