"""Bake the production Babylon library into local PNGs; no runtime WebGL thumbnails."""
import base64,hashlib,json,os,subprocess,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

SOURCES=['panelBabylonGeometry.ts','panelCadModel.ts','panelDeviceGeometry.ts','panelDeviceMesh.ts','panelCadLighting.ts','panelComponentThumbnails.ts','panelCadMaterials.ts','panelCadLibrary.ts','panelAdditionalDeviceGeometry.ts','panelVisualExperience.ts']
def main():
 subprocess.run(['node','--input-type=module','-e',"""
 import {build} from 'esbuild';import {mkdir,writeFile} from 'node:fs/promises';
 const dir='.tools.local/cad-component-thumbnails';await mkdir(dir,{recursive:true});
 await build({stdin:{contents:`import {componentThumbnail} from './src/quotation/panelComponentThumbnails';import {cadTemplates} from './src/quotation/panelCadModel';window.renderLibrary=async()=>{const result={};for(const template of cadTemplates)result[template.key]=await componentThumbnail(template,new AbortController().signal);return result;};`,resolveDir:process.cwd()},bundle:true,format:'iife',outfile:dir+'/app.js',logLevel:'silent'});
 await writeFile(dir+'/index.html','<!doctype html><meta charset="utf-8"><title>CAD thumbnail generator</title><script src="app.js"></script>');
 """],check=True)
 class Handler(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True,args=['--enable-webgl','--ignore-gpu-blocklist'])
   try:
    page=browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/cad-component-thumbnails/index.html');images=page.evaluate('()=>window.renderLibrary()');assert len(images)>0 and not errors,(len(images),errors)
    destination=Path('public/cad-components');destination.mkdir(parents=True,exist_ok=True)
    for key,url in images.items():
     assert url.startswith('data:image/png;base64,');(destination/(key+'.png')).write_bytes(base64.b64decode(url.split(',',1)[1]))
    manifest={'renderer':'Production Babylon geometry and studio lighting','browser':browser.version,'size':[160,144],'sources':{name:hashlib.sha256((Path('src/quotation')/name).read_text(encoding='utf8').encode('utf8')).hexdigest() for name in SOURCES},'templates':list(images)}
    (destination/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8');print('Generated '+str(len(images))+' production CAD thumbnails')
   finally:browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
