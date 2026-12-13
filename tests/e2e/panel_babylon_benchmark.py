"""Measured browser rendering benchmark. Synthetic assemblies, actual Babylon and WebGL."""
import json,os,threading,time
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
OUT=Path(os.environ.get('TERCIS_PANEL_BENCHMARK_OUT') or 'output/panel-babylon-20261210')
def main():
 OUT.mkdir(parents=True,exist_ok=True)
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/preview/','/catalog/','/cad-components/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();rows=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True,args=['--enable-webgl','--ignore-gpu-blocklist','--enable-precise-memory-info'])
  try:
   for count in json.loads(os.environ.get('TERCIS_PANEL_BENCHMARK_COUNTS','[100,250,500,1000]')):
    page=browser.new_page(viewport={'width':1600,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
    page.evaluate("""count=>{const q=window.__qa,id=n=>'90000000-0000-4000-8000-'+String(n).padStart(12,'0');q.workspaceBudgets=[{id:'design-0',ref:'ORC-2026-0001',name:'Benchmark '+count,status:'rascunho',organization_id:'org-a',created_by:'00000000-0000-4000-8000-000000000001',company_id:null,assigned_to:null,version:1,date:'2026-12-10',valid_until:'2027-01-10',include_tax:false,tax_rate:23,items:[],panels:[{id:id(1),name:'Benchmark '+count,serial_number:''}],studio:{schema:1,groups:[],assignments:{},panel_specs:{[id(1)]:{width:6000,height:8000,depth:300,assembly:{schema:1,cabinet:{width:6000,height:8000,depth:300,doors:'single',hinge:'left',material:'steel',color:'#c6cecf',plate:true},entities:Array.from({length:count},(_,i)=>({id:id(i+10),kind:['breaker','contactor','power_supply','plc'][i%4],label:'Benchmark '+i,surface:'plate',x:40+(i%40)*140,y:40+Math.floor(i/40)*220,width:54,height:100,depth:75,rotation:0,locked:false,illustrative:true}))}}}}}];q.versions['design-0']=1;q.changeProfile({full_name:'CAD benchmark'});}""",count)
    page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Quadros elétricos',exact=True).click()
    start=time.perf_counter();page.get_by_role('button',name='Abrir configurador Babylon.js',exact=True).click();page.wait_for_function("n=>{const s=window.__cadProbe.scene();return s?.getFrameId()>2&&s.meshes.filter(m=>m.id.startsWith('90000000')&&m.metadata?.cadId===m.id).length===n}",arg=count,timeout=30000);load=(time.perf_counter()-start)*1000
    page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Interior',exact=False).click();page.get_by_label('Qualidade visual',exact=True).select_option(os.environ.get('TERCIS_PANEL_BENCHMARK_QUALITY','balanced'));page.wait_for_timeout(3000)
    print('Loaded '+str(count)+' components in '+str(round(load,2))+' ms',flush=True)
    sample_script="""async()=>{const s=window.__cadProbe.scene(),e=s.getEngine();await new Promise(resolve=>setTimeout(resolve,500));return await new Promise(resolve=>{const frames=[];const start=performance.now();let last=start;const o=s.onAfterRenderObservable.add(()=>{const now=performance.now();frames.push(now-last);last=now;});setTimeout(()=>{s.onAfterRenderObservable.remove(o);frames.sort((a,b)=>a-b);resolve({sampleMs:performance.now()-start,frames:frames.length,fps:frames.length*1000/(performance.now()-start),frameP95Ms:frames[Math.floor(frames.length*.95)]??null,meshes:s.meshes.length,activeMeshes:s.getActiveMeshes().length,vertices:s.getTotalVertices(),heapBytes:performance.memory?.usedJSHeapSize??null,webgl:e.webGLVersion,renderer:e._gl?.getParameter(e._gl.RENDERER)});},3000);});} """
    interrupted=[]
    def measure():
     for attempt in range(3):
      result=page.evaluate(sample_script)
      if 2800<=result['sampleMs']<=6000:return result
      interrupted.append({'sampleMs':result['sampleMs'],'reason':'Timer interrupted or browser suspended; excluded from FPS comparison'})
     raise AssertionError('The browser environment interrupted three measurement windows')
    initial_sample=measure();sample=measure()
    before_detail=page.evaluate("()=>window.__cadProbe.scene().getMeshById('90000000-0000-4000-8000-000000000010').getChildMeshes()[0].getTotalVertices()");scene_id=page.evaluate('window.__cadProbe.scene().uid');page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Interior',exact=False).click();page.wait_for_timeout(200)
    pos=page.evaluate("()=>window.__cadProbe.project([-2933,3910,-74])");start=time.perf_counter();page.mouse.click(pos['x'],pos['y']);page.locator('.pb-inspector').get_by_role('heading',name='Benchmark 0',exact=True).wait_for();selection=(time.perf_counter()-start)*1000;assert scene_id==page.evaluate('window.__cadProbe.scene().uid');assert not errors,errors
    after_detail=page.evaluate("()=>window.__cadProbe.scene().getMeshById('90000000-0000-4000-8000-000000000010').getChildMeshes()[0].getTotalVertices()");assert after_detail>before_detail if count>250 or os.environ.get('TERCIS_PANEL_BENCHMARK_QUALITY')=='performance' else after_detail==before_detail,'Selecting a compact instance must restore its full geometry without recreating the scene'
    page.screenshot(path=str(OUT/f'benchmark-{count}.png'));row={'excludedSamples':interrupted,'initialSample':initial_sample,'quality':os.environ.get('TERCIS_PANEL_BENCHMARK_QUALITY','balanced'),'surface':'interior','components':count,'loadMs':round(load,2),'selectionMs':round(selection,2),**sample};rows.append(row);print(json.dumps(row),flush=True);page.close()
   (OUT/'browser-benchmarks.json').write_text(json.dumps({'scope':'Local headless Edge, isolated synthetic transport, real Babylon/WebGL; Two consecutive 3-second interior samples after 3.5s warmup; top-level metrics are the second sample, initialSample preserves cold shader cost; initial load measured separately. Heap is JS only, not GPU memory.','browser':browser.version,'results':rows},indent=2),encoding='utf8')
  finally:browser.close();server.shutdown()
if __name__=='__main__':main()
