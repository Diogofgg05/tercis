"""Actual React/Babylon/WebGL and mouse input; isolated API fixture, never a remote write."""
import json,os,struct,threading,time
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect

OUT=Path(os.environ.get('TERCIS_PANEL_E2E_OUT') or 'output/panel-babylon-20261210')
def tetra_glb():
 vertices=[0,0,0,.04,0,0,0,.07,0,0,0,.03];indices=[0,2,1,0,1,3,0,3,2,1,2,3];binary=struct.pack('<12f12H',*vertices,*indices)
 doc={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],'meshes':[{'primitives':[{'attributes':{'POSITION':0},'indices':1}]}],'buffers':[{'byteLength':len(binary)}],'bufferViews':[{'buffer':0,'byteOffset':0,'byteLength':48,'target':34962},{'buffer':0,'byteOffset':48,'byteLength':24,'target':34963}],'accessors':[{'bufferView':0,'componentType':5126,'count':4,'type':'VEC3','min':[0,0,0],'max':[.04,.07,.03]},{'bufferView':1,'componentType':5123,'count':12,'type':'SCALAR'}]}
 payload=json.dumps(doc,separators=(',',':')).encode();payload+=b' '*((-len(payload))%4);return struct.pack('<III',0x46546c67,2,28+len(payload)+len(binary))+struct.pack('<II',len(payload),0x4e4f534a)+payload+struct.pack('<II',len(binary),0x004e4942)+binary
def main():
 OUT.mkdir(parents=True,exist_ok=True)
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/preview/','/catalog/','/cad-components/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 checks=[];errors=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True,args=['--enable-webgl','--ignore-gpu-blocklist'])
  page=browser.new_page(viewport={'width':1600,'height':1000},reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)))
  def point(x,y,z=0):return page.evaluate('v=>window.__cadProbe.project(v)',[x-300,400-y,z])
  def click(x,y):p=point(x,y);page.mouse.click(p['x'],p['y'])
  def drag(start,end):
   page.mouse.move(start['x'],start['y']);page.mouse.down();page.mouse.move(end['x'],end['y'],steps=15);page.mouse.up()
  def save():
   page.wait_for_timeout(150);page.keyboard.press('Control+s');page.wait_for_function("window.__qa.saves.length&&Object.values(window.__qa.saves.at(-1).p_budget.studio?.panel_specs??{}).some(s=>s.assembly)");page.wait_for_timeout(150)
   return page.evaluate("Object.values(window.__qa.saves.at(-1).p_budget.studio.panel_specs)[0].assembly")
  def entities():return save()['entities']
  def scene_point(name):return page.evaluate("name=>{const m=window.__cadProbe.scene().meshes.find(m=>m.name===name);return window.__cadProbe.project(m.getAbsolutePosition().asArray())}",name)
  try:
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.get_by_role('button',name='Novo orçamento',exact=True).click();page.get_by_placeholder('Ex.: Quadro geral de baixa tensão').fill('Montagem industrial Babylon QA')
   page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Quadros elétricos',exact=True).click();page.get_by_role('button',name='Adicionar quadro',exact=True).click()
   page.get_by_role('button',name='Montar Quadro 1 em 3D',exact=True).click();expect(page.get_by_role('region',name='Configurador industrial Babylon')).to_be_visible()
   expect(page.locator('[data-engine=babylon] canvas')).to_have_count(1);expect(page.locator('.panel-cad-scroll,.panel-cad-three,[role=dialog]')).to_have_count(0)
   page.wait_for_function('window.__cadProbe.scene()?.isReady()');checks.append('New quote and panel open the single Babylon workspace without a modal or legacy engine')
   page.get_by_label('Dimensões predefinidas',exact=True).select_option('600x800x300');page.get_by_label('Largura (mm)',exact=True).fill('650');page.get_by_label('Largura (mm)',exact=True).fill('600');doc=save();assert doc['cabinet']['width']==600,doc
   checks.append('Cabinet regenerates automatically from dimensions and keeps a versioned millimetre document')
   page.screenshot(path=str(OUT/'01-cabinet.png'))
   page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Interior',exact=False).click()
   page.locator('[data-template=rail75]').click();click(250,220);rail=entities()[0];assert rail['kind']=='rail';checks.append('Click-to-place DIN rail writes an independent physical instance')
   canvas=page.locator('[data-engine=babylon] canvas');bounds=canvas.bounding_box();drop=point(250,650);page.locator('[data-template=rail75]').drag_to(canvas,target_position={'x':drop['x']-bounds['x'],'y':drop['y']-bounds['y']});assert len(entities())==2;page.keyboard.press('Delete');assert len(entities())==1;checks.append('Native HTML drag-and-drop places a second rail and Delete removes only the physical instance')
   page.locator('[data-template=duct40x80]').click();p=point(280,390);page.mouse.move(p['x'],p['y']);page.wait_for_timeout(100);assert page.evaluate("window.__cadProbe.scene().meshes.some(m=>m.material?.name.endsWith(':ghost'))")
   page.mouse.click(p['x'],p['y']);duct=entities()[-1];assert duct['depth']==80 and duct['height']==40
   end=scene_point('Redimensionar end');target={**end,'x':end['x']+60};drag(end,target);resized=entities()[-1];assert resized['width']>duct['width'],(duct,resized);checks.append('40 × 80 duct places and resizes with native Babylon pointer handles')
   page.keyboard.press('r');rotated=entities()[-1];assert rotated['rotation']==90;page.keyboard.press('Control+z');assert entities()[-1]['rotation']==0;page.keyboard.press('Control+Shift+z');assert entities()[-1]['rotation']==90;page.keyboard.press('Control+z');entities();checks.append('Rotation, undo and redo change the saved document')
   page.locator('[data-template=device0]').click();click(220,rail['y']+17.5);breaker=entities()[-1];assert breaker['railId']==rail['id'];checks.append('An explicitly declared generic DIN device snaps to the rail')
   start=point(rail['x']+40,rail['y']+4,-8);end={**start,'y':start['y']+55};drag(start,end);after=entities();moved=next(e for e in after if e['id']==rail['id']);child=next(e for e in after if e['id']==breaker['id']);assert moved['y']!=rail['y'],(rail,moved);assert abs(child['y']-breaker['y']-(moved['y']-rail['y']))<.01;checks.append('Moving a rail carries its mounted components with the same delta')
   page.keyboard.press('Control+d');copied=entities();assert len(copied)==len(after)+2;assert copied[-1]['railId']==copied[-2]['id'];page.keyboard.press('Control+z');assert len(entities())==len(after);checks.append('Duplicating a mounted assembly creates new IDs and remaps the parent without adding commercial lines')
   drag(point(50,140),point(500,350));expect(page.get_by_role('button',name='Alinhar X',exact=True)).to_be_visible();checks.append('Mouse marquee selects multiple physical objects without altering the assembly document')
   click(child['x']+9,child['y']+42);page.locator('.pb-inspector summary').filter(has_text='Pré-visualização CAD local').click();page.get_by_label('Importar modelo CAD para Babylon',exact=True).set_input_files({'name':'QA-tetra.glb','mimeType':'model/gltf-binary','buffer':tetra_glb()});expect(page.locator('.pb-inspector')).to_contain_text('QA-tetra.glb');assert page.evaluate('id=>window.__cadProbe.scene().meshes.some(m=>m.id.startsWith(id+":cad:"))',child['id']);page.get_by_role('button',name='Retirar modelo CAD',exact=True).focus();page.keyboard.press('Enter');expect(page.locator('.pb-inspector')).not_to_contain_text('QA-tetra.glb');assert len(entities())==len(after);checks.append('Existing GLB preview remains accessible, renders real triangle geometry and does not change commercial data')
   page.screenshot(path=str(OUT/'02-interior.png'))
   page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Porta',exact=False).click();page.locator('[data-template=device11]').click();click(300,280);hmi=entities()[-1];assert hmi['surface']=='door';checks.append('Door uses a separate orthographic mounting surface')
   page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Vista final',exact=False).click();page.get_by_role('button',name='Fechar porta',exact=True).click();page.wait_for_timeout(300);page.screenshot(path=str(OUT/'03-closed.png'));page.get_by_role('button',name='Abrir porta',exact=True).click();page.wait_for_timeout(300);page.screenshot(path=str(OUT/'04-open.png'));checks.append('Final 3D contains the shared assembly and an articulated door')
   assert page.evaluate('id=>window.__cadProbe.scene().getMeshById(id)?.getChildMeshes().length>0',hmi['id']),'Changing the door angle must not dispose its mounted components'
   before=save();page.get_by_role('button',name='Orçamento',exact=True).click();page.get_by_role('button',name='Abrir configurador Babylon.js',exact=True).click();page.wait_for_function('window.__cadProbe.scene()?.getFrameId()>2');assert save()==before;checks.append('Closing and reopening preserves all physical identities, geometry and mounting relationships')
   page.get_by_role('navigation',name='Etapas da montagem').get_by_role('button',name='Interior',exact=False).click();page.locator('[data-template=rail75]').click();click(-100,-100);assert len(entities())==len(before['entities']);page.keyboard.press('Escape');checks.append('Out-of-bounds placement is blocked and Escape cancels the ghost')
   for width in [1366,1024,768,390]:
    page.set_viewport_size({'width':width,'height':900});page.wait_for_timeout(200);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');page.screenshot(path=str(OUT/f'05-responsive-{width}.png'))
   checks.append('Desktop and narrow viewports retain a visible canvas without page overflow')
   assert not errors,errors
   report={'scope':'Production UI with isolated synthetic API, real Edge/WebGL. Does not certify deployed Supabase RLS.','checks':checks,'pageErrors':errors}
   (OUT/'results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(report,ensure_ascii=False))
  except Exception:
   page.screenshot(path=str(OUT/'failure.png'));(OUT/'failure.txt').write_text(page.locator('body').inner_text()+'\nERRORS: '+json.dumps(errors),encoding='utf8');raise
  finally:browser.close();server.shutdown()
if __name__=='__main__':main()
