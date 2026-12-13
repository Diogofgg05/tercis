"""Actual Vite transformations, local OCCT worker/WASM and installed Three parsers.
Run with the workspace Vite server on 127.0.0.1:5417. All geometry is self-authored.
"""
import base64,json,struct
from pathlib import Path
from playwright.sync_api import sync_playwright
from panel_babylon import tetra_glb
ROOT=Path('output/industrial-visual-5/imports')
HTML='''<!doctype html><meta charset="utf-8"><title>TERCIS native CAD import verification</title><script type="module">
import {importCadModel} from '/src/quotation/panelCadImport.ts';
import {convertCadGeometry} from '/src/quotation/panelBabylonImport.ts';
window.parseCad=async(name,bytes)=>{const model=await importCadModel(new File([new Uint8Array(bytes)],name));try{const result=convertCadGeometry(model);return {format:result.format,size:result.sizeMm,parts:result.parts.length,triangles:result.parts.reduce((n,p)=>n+p.indices.length/3,0)};}finally{model.scene.traverse(obj=>{obj.geometry?.dispose();for(const m of Array.isArray(obj.material)?obj.material:obj.material?[obj.material]:[])m.dispose();});}};
</script>'''
def main():
 ROOT.mkdir(parents=True,exist_ok=True);Path('.tools.local/import-fixture.html').write_text(HTML,encoding='utf8')
 glb=tetra_glb();size=struct.unpack_from('<I',glb,12)[0];gltf=json.loads(glb[20:20+size]);binary=glb[28+size:];gltf['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(binary).decode()
 obj=b'v 0 0 0\nv 30 0 0\nv 0 40 0\nv 0 0 20\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4\n'
 vertices=[(0,0,0),(30,0,0),(0,40,0),(0,0,20)];stl='solid tetra\n'
 for face in [(0,2,1),(0,1,3),(0,3,2),(1,2,3)]:stl+='facet normal 0 0 0\nouter loop\n'+''.join('vertex '+' '.join(str(v) for v in vertices[i])+'\n' for i in face)+'endloop\nendfacet\n'
 stl+='endsolid tetra\n';rows=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True);page=browser.new_page();outbound=[];page.on('request',lambda r:outbound.append(r.url) if 'evil.example' in r.url else None);page.goto('http://127.0.0.1:5417/.tools.local/import-fixture.html');page.wait_for_function('typeof window.parseCad==="function"')
  try:
   for name,data,expected in [('tetra.step',Path('tests/fixtures/panel-tetra.step').read_bytes(),[30,40,20]),('tetra.stp',Path('tests/fixtures/panel-tetra.step').read_bytes(),[30,40,20]),('tetra.obj',obj,[30,40,20]),('tetra.stl',stl.encode(),[30,40,20]),('tetra.glb',glb,[40,70,30]),('tetra.gltf',json.dumps(gltf).encode(),[40,70,30])]:
    result=page.evaluate('async v=>window.parseCad(v.name,v.bytes)',{'name':name,'bytes':list(data)});assert result['triangles']==4,(name,result);assert all(abs(a-b)<.001 for a,b in zip(result['size'],expected)),(name,result);rows.append({'file':name,**result})
   forbidden={**gltf,'buffers':[{'byteLength':72,'uri':'https://evil.example/geometry.bin'}]};result=page.evaluate('async v=>{try{await window.parseCad("external.gltf",v);return "accepted";}catch(e){return e.message;}}',list(json.dumps(forbidden).encode()));assert 'externos' in result.lower(),result;assert not outbound
   (ROOT/'results.json').write_text(json.dumps({'scope':'Actual Vite + local OCCT worker/WASM + Three parsers; self-authored geometry only','models':rows,'externalResourcesBlocked':True},ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(rows))
  finally:browser.close()
if __name__=='__main__':main()
