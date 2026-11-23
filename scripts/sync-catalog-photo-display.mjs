// Only display fields enter the frontend bundle; provenance stays in audit data.
import {readFile,writeFile} from 'node:fs/promises';
const photos=(await Promise.all(['abb-product-photos.json','vendor-product-photos.json'].map(async name=>JSON.parse(await readFile('data/'+name,'utf8'))))).flat();
await writeFile('data/product-photo-display.json',JSON.stringify(photos.map(({path,manufacturer,reference,model,width,height})=>({path,manufacturer,reference,model,width,height})))+'\n');
console.log('Generated compact display registry for '+photos.length+' verified photographs');
