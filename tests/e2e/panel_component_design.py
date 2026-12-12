"""Visual inspection of the production component geometry and thumbnail renderer."""
import json,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
OUT=Path('output/panel-component-design-20261212')
def main():
 OUT.mkdir(parents=True,exist_ok=True)
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/preview/','/catalog/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True,args=['--enable-webgl','--ignore-gpu-blocklist'])
  page=browser.new_page(viewport={'width':1800,'height':1100});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  try:
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate("""()=>{const q=window.__qa,id=n=>'92000000-0000-4000-8000-'+String(n).padStart(12,'0');const samples=[['breaker','Disjuntor 1P',60,120,18,85,70],['breaker','Disjuntor 3P',180,120,54,85,70],['contactor','Contactor',340,120,45,85,80],['safety_relay','Relé de segurança',500,120,45,100,110],['relay','Relé auxiliar',660,120,22,80,65],['power_supply','Fonte de alimentação',60,350,55,125,110],['plc','PLC',220,350,90,100,75],['vfd','Variador',400,350,100,180,140],['terminal','Borne',620,350,6,50,45],['hmi','HMI',80,120,180,130,45],['button','Botão',400,140,30,30,50],['fan','Ventilador',560,120,120,120,40]];const entities=samples.map(([kind,label,x,y,width,height,depth],i)=>({id:id(i+10),kind,label,surface:i>=9?'door':'plate',x,y,width,height,depth,rotation:0,locked:false,illustrative:true}));window.__designEntities=entities;q.workspaceBudgets=[{id:'design-0',ref:'ORC-2026-0001',name:'Design de componentes',status:'rascunho',organization_id:'org-a',created_by:'00000000-0000-4000-8000-000000000001',company_id:null,assigned_to:null,version:1,date:'2026-12-12',valid_until:'2027-01-12',items:[],panels:[{id:id(1),name:'Montagem industrial',serial_number:''}],studio:{schema:1,groups:[],assignments:{},panel_specs:{[id(1)]:{width:800,height:800,depth:300,assembly:{schema:1,cabinet:{width:800,height:800,depth:300,doors:'single',hinge:'left',material:'steel',color:'#c6cecf',plate:true},entities}}}}}];q.versions['design-0']=1;q.changeProfile({full_name:'Component design QA'});}""")
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Quadros elétricos',exact=True).click();page.get_by_role('button',name='Abrir configurador Babylon.js',exact=True).click()
   page.wait_for_function('window.__cadProbe.scene()?.getFrameId()>3');page.wait_for_function('document.querySelectorAll(".pb-component-thumbnail").length>=10',timeout=45000)
   page.locator('.pb-library').evaluate('node=>node.scrollTop=node.scrollHeight');page.wait_for_function('document.querySelectorAll(".pb-component-thumbnail").length>=23',timeout=45000);page.locator('.pb-library').evaluate('node=>node.scrollTop=0');page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Interior',exact=False).click()
   page.get_by_role('button',name='Grelha (G)',exact=True).click();angles=page.evaluate('()=>{const c=window.__cadProbe.scene().activeCamera;return [c.alpha,c.beta]}');page.screenshot(path=str(OUT/'assembly-front.png'))
   for index in [1,2,3,5,6,7]:
    e=page.evaluate('i=>window.__designEntities[i]',index);pos=page.evaluate('e=>window.__cadProbe.project([e.x+e.width/2-400,400-e.y-e.height/2,-e.depth*.9])',e);page.mouse.click(pos['x'],pos['y']);expect(page.locator('.pb-inspector h3')).to_have_text(e['label']);page.keyboard.press('f');page.wait_for_timeout(200);page.locator('.pb-viewport').screenshot(path=str(OUT/(e['kind']+'-front.png')));page.get_by_role('button',name='Ajustar à cena',exact=True).click();page.wait_for_timeout(250);assert page.evaluate('()=>{const c=window.__cadProbe.scene().activeCamera;return [c.alpha,c.beta]}')==angles,'Framing must preserve the camera orientation'
   page.get_by_role('button',name='3D',exact=True).click();page.keyboard.press('f');page.wait_for_timeout(200);page.locator('.pb-viewport').screenshot(path=str(OUT/'vfd-3d.png'))
   page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Porta',exact=False).click()
   e=page.evaluate('window.__designEntities[9]');pos=page.evaluate('e=>window.__cadProbe.project([e.x+e.width/2-400,400-e.y-e.height/2,-e.depth*.9])',e);page.mouse.click(pos['x'],pos['y']);expect(page.locator('.pb-inspector h3')).to_have_text('HMI');page.keyboard.press('f');page.wait_for_timeout(200);page.locator('.pb-viewport').screenshot(path=str(OUT/'hmi-front.png'))
   page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Vista final',exact=False).click();page.screenshot(path=str(OUT/'assembly-3d.png'))
   page.locator('.pb-library').evaluate('node=>node.scrollTop=node.scrollHeight');page.locator('.pb-library').screenshot(path=str(OUT/'library-thumbnails.png'))
   assert not errors,errors
   textures=page.evaluate("()=>window.__cadProbe.scene().textures.filter(t=>t.name.startsWith('cad-label:')).map(t=>t.name)");assert len(textures)>=8,textures
   (OUT/'results.json').write_text(json.dumps({'scope':'Production Babylon workspace in real Edge with synthetic data','componentInstances':12,'thumbnailCount':page.locator('.pb-component-thumbnail').count(),'labelTextures':textures,'pageErrors':errors},ensure_ascii=False,indent=2),encoding='utf8');print('PASS component geometry, rendered thumbnails and labels')
  except Exception:
   page.screenshot(path=str(OUT/'failure.png'));(OUT/'failure.txt').write_text(page.locator('body').inner_text()+'\n'+json.dumps(errors),encoding='utf8');raise
  finally:browser.close();server.shutdown()
if __name__=='__main__':main()
