import {readFile,readdir} from 'node:fs/promises';

/** Use the production typeface in HTTP and file:// fixtures without a font CDN. */
export async function fixtureStyles(){
  const file=(await readdir('dist/assets')).find(name=>/^index-.*\.css$/.test(name));
  const css=await readFile('dist/assets/'+file,'utf8');
  const font=await readFile('public/fonts/manrope-variable.ttf');
  return css.replaceAll('/fonts/manrope-variable.ttf','data:font/ttf;base64,'+font.toString('base64'));
}
