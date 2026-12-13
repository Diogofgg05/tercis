"""Visual inspection of the production component geometry and thumbnail renderer."""
import json,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
OUT=Path(os.environ.get('TERCIS_COMPONENT_DESIGN_OUT') or 'output/industrial-visual-5/after')
TEMPLATES=len(json.loads(Path('public/cad-components/manifest.json').read_text(encoding='utf8'))['templates'])
def main():
 OUT.mkdir(parents=True,exist_ok=True)
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/preview/','/catalog/','/cad-components/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True,args=['--enable-webgl','--ignore-gpu-blocklist'])
  page=browser.new_page(viewport={'width':1800,'height':1100});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  def settle():
   frame=page.evaluate('window.__cadProbe.scene().getFrameId()');page.wait_for_function('frame=>window.__cadProbe.scene().getFrameId()>frame+3',arg=frame)
  try:
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate("""()=>{const q=window.__qa,id=n=>'92000000-0000-4000-8000-'+String(n).padStart(12,'0');const samples=[['breaker','Disjuntor 1P',60,120,18,85,70],['breaker','Disjuntor 3P',180,120,54,85,70],['contactor','Contactor',340,120,45,85,80],['safety_relay','Relé de segurança',500,120,45,100,110],['relay','Relé auxiliar',660,120,22,80,65],['power_supply','Fonte de alimentação',60,350,55,125,110],['plc','PLC',220,350,90,100,75],['vfd','Variador',400,350,100,180,140],['terminal','Borne',620,350,6,50,45],['hmi','HMI',80,120,180,130,45],['button','Botão',400,140,30,30,50],['fan','Ventilador',560,120,120,120,40],['motor_breaker','Motor 3F',70,610,45,90,90],['breaker','Disjuntor 2F',170,610,36,85,70],['breaker','Disjuntor 4P',260,610,72,85,70],['rail','Carril perfurado',390,610,300,35,7.5],['duct','Calha ranhurada aberta',390,690,300,40,80]];const entities=samples.map(([kind,label,x,y,width,height,depth],i)=>({id:id(i+10),kind,label,surface:i>=9&&i<=11?'door':'plate',x,y,width,height,depth,rotation:0,locked:false,illustrative:true}));entities[16].cover=false;window.__designEntities=entities;q.workspaceBudgets=[{id:'design-0',ref:'ORC-2026-0001',name:'Design de componentes',status:'rascunho',organization_id:'org-a',created_by:'00000000-0000-4000-8000-000000000001',company_id:null,assigned_to:null,version:1,date:'2026-12-12',valid_until:'2027-01-12',items:[],panels:[{id:id(1),name:'Montagem industrial',serial_number:''}],studio:{schema:1,groups:[],assignments:{},panel_specs:{[id(1)]:{width:800,height:800,depth:300,assembly:{schema:1,cabinet:{width:800,height:800,depth:300,doors:'single',hinge:'left',material:'steel',color:'#c6cecf',plate:true},entities}}}}}];q.versions['design-0']=1;q.changeProfile({full_name:'Component design QA'});}""")
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Quadros elétricos',exact=True).click();page.get_by_role('button',name='Abrir configurador Babylon.js',exact=True).click()
   page.wait_for_function('window.__cadProbe.scene()?.getFrameId()>3');page.locator('.pb-component-thumbnail').evaluate_all('images=>images.forEach(image=>image.loading="eager")');page.wait_for_function('document.querySelectorAll(".pb-component-thumbnail").length==='+str(TEMPLATES)+'&&[...document.querySelectorAll(".pb-component-thumbnail")].every(img=>img.complete&&img.naturalWidth===160)',timeout=45000);library_count=page.locator('.pb-component-thumbnail').count()
   page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Interior',exact=False).click()
   page.get_by_role('button',name='Grelha (G)',exact=True).click();angles=page.evaluate('()=>{const c=window.__cadProbe.scene().activeCamera;return [c.alpha,c.beta]}');page.screenshot(path=str(OUT/'assembly-front.png'))
   for index in [1,2,3,5,6,12,13,14,7]:
    e=page.evaluate('i=>window.__designEntities[i]',index);pos=page.evaluate('e=>window.__cadProbe.project([e.x+e.width/2-400,400-e.y-e.height/2,-e.depth*.9])',e);page.mouse.click(pos['x'],pos['y']);expect(page.locator('.pb-inspector h3')).to_have_text(e['label']);page.keyboard.press('f');settle();page.locator('.pb-viewport').screenshot(path=str(OUT/(e['kind']+('-'+str(e['width']) if e['kind']=='breaker' else '')+'-front.png')));page.get_by_role('button',name='Ajustar à cena',exact=True).click();settle();assert page.evaluate('()=>{const c=window.__cadProbe.scene().activeCamera;return [c.alpha,c.beta]}')==angles,'Framing must preserve the camera orientation'
   page.get_by_role('button',name='3D',exact=True).click();page.keyboard.press('f');settle();page.locator('.pb-viewport').screenshot(path=str(OUT/'vfd-3d.png'))
   page.get_by_role('button',name='Frente',exact=True).click();settle()
   for index in [15,16]:
    e=page.evaluate('i=>window.__designEntities[i]',index);pos=page.evaluate('e=>window.__cadProbe.project([e.x+e.width/2-400,400-e.y-e.height/2,-1])',e);page.mouse.click(pos['x'],pos['y']);expect(page.locator('.pb-inspector h3')).to_have_text(e['label']);page.get_by_role('button',name='3D',exact=True).click();page.keyboard.press('f');settle();page.locator('.pb-viewport').screenshot(path=str(OUT/(e['kind']+'-3d.png')));page.get_by_role('button',name='Frente',exact=True).click();settle()
   frame=page.evaluate('window.__cadProbe.scene().getFrameId()');page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Porta',exact=False).click();page.wait_for_function('frame=>window.__cadProbe.scene().getFrameId()>frame+3&&window.__cadProbe.scene().activeCamera.mode===1',arg=frame)
   e=page.evaluate('window.__designEntities[9]');pos=page.evaluate('e=>window.__cadProbe.project([e.x+e.width/2-400,400-e.y-e.height/2,-e.depth*.9])',e);page.mouse.click(pos['x'],pos['y']);expect(page.locator('.pb-inspector h3')).to_have_text('HMI');page.keyboard.press('f');settle();page.locator('.pb-viewport').screenshot(path=str(OUT/'hmi-front.png'))
   page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Vista final',exact=False).click();page.screenshot(path=str(OUT/'assembly-3d.png'))
   page.locator('.pb-library').evaluate('node=>node.scrollTop=node.scrollHeight');page.locator('.pb-library').screenshot(path=str(OUT/'library-thumbnails.png'))
   assert not errors,errors
   textures=page.evaluate("()=>window.__cadProbe.scene().textures.filter(t=>t.name.startsWith('cad-label:')).map(t=>t.name)");assert len(textures)>=8,textures
   studio=page.evaluate("()=>{const s=window.__cadProbe.scene();return {environment:s.environmentTexture?.name,markings:s.textures.filter(t=>t.name.startsWith('cad-print:')).length}}")
   assert studio['environment']=='TERCIS · studio procedural' and studio['markings']>=8,studio
   (OUT/'results.json').write_text(json.dumps({'scope':'Production Babylon workspace in real Edge with synthetic data','componentInstances':17,'thumbnailCount':library_count,'labelTextures':textures,'studio':studio,'cameraOrientationPreserved':True,'pageErrors':errors},ensure_ascii=False,indent=2),encoding='utf8');print('PASS component geometry, rendered thumbnails, studio reflections and markings')
  except Exception:
   page.screenshot(path=str(OUT/'failure.png'));(OUT/'failure.txt').write_text(page.locator('body').inner_text()+'\n'+json.dumps(errors),encoding='utf8');raise
  finally:browser.close();server.shutdown()
if __name__=='__main__':main()
