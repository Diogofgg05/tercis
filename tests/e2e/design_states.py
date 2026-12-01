"""Authentication, keyboard, dialogs, offline recovery and real background reader."""
import os,shutil,threading,json
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith('/catalog/') else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 folder=Path('output/design-review')/os.environ.get('TERCIS_DESIGN_STATES','states');folder.mkdir(parents=True,exist_ok=True)
 origin='http://127.0.0.1:'+str(server.server_port)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('chromium') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
   axe=Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js');audits=[]
   def audit(name):
    if not axe.exists():return
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(axe))
    report=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}")
    audits.append({'state':name,**report})
   for width in [1440,390]:
    page.set_viewport_size({'width':width,'height':1000 if width>640 else 844})
    for state,heading in [('login','Bem-vindo de volta'),('recovery','Definir nova palavra-passe'),('pending','Conta a aguardar aprovação'),('mfa','Verificação de segurança'),('error','Não foi possível apresentar esta página')]:
     page.goto(origin+'/.tools.local/design-states/index.html?state='+state)
     page.get_by_role('heading',name=heading,exact=True).wait_for()
     page.evaluate('async()=>{await document.fonts.ready;}')
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(state,width)
     page.screenshot(path=str(folder/f'{state}-{width}.png'),full_page=True)
     audit(state+'-'+str(width))
   page.set_viewport_size({'width':1440,'height':1000})
   page.goto(origin+'/.tools.local/phase30/index.html')
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for();errors=[]
   page.on('pageerror',lambda error:errors.append(str(error)))
   # A focus event must refresh real server readers without using refresh buttons.
   page.evaluate("window.__qa.companies=[{id:'new-company',name:'Atualização automática comprovada',active:true}];window.dispatchEvent(new Event('focus'))")
   expect(page.locator('.studio-sync')).to_have_attribute('data-state','current')
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Clientes',exact=True).click()
   expect(page.get_by_role('button',name='Atualização automática comprovada',exact=True)).to_be_visible()
   page.get_by_role('button',name='Novo cliente',exact=True).click()
   dialog=page.get_by_role('dialog');expect(dialog).to_be_visible()
   assert dialog.locator('xpath=..').get_attribute('class').find('is-drawer')>=0
   assert dialog.evaluate('el=>el.contains(document.activeElement)')
   # Polling/focus is forbidden while an editable drawer is open.
   count=page.evaluate("window.__qa.calls.filter(call=>call.table==='companies').length")
   field=dialog.get_by_role('textbox',name='Nome da empresa',exact=False);field.fill('Texto preservado')
   page.evaluate("window.dispatchEvent(new Event('focus'))");page.wait_for_timeout(500)
   assert page.evaluate("window.__qa.calls.filter(call=>call.table==='companies').length")==count
   expect(field).to_have_value('Texto preservado')
   page.screenshot(path=str(folder/'client-drawer-1440.png'),full_page=False)
   page.set_viewport_size({'width':390,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   page.screenshot(path=str(folder/'client-drawer-390.png'),full_page=False)
   audit('client-drawer-390')
   # Nested discard confirmation keeps focus inside its own dialog.
   dialog.get_by_role('button',name='Fechar janela',exact=True).click()
   confirm=page.get_by_role('dialog',name='Descartar alterações do cliente?',exact=True)
   expect(confirm).to_be_visible();assert confirm.evaluate('el=>el.contains(document.activeElement)');audit('discard-confirmation')
   confirm.get_by_role('button',name='Descartar alterações',exact=True).click()
   expect(page.get_by_role('dialog')).to_have_count(0)
   page.set_viewport_size({'width':1440,'height':1000})
   page.keyboard.press('Control+k');palette=page.get_by_role('dialog');expect(palette).to_be_visible()
   page.screenshot(path=str(folder/'command-palette-1440.png'),full_page=False)
   audit('command-palette')
   page.keyboard.press('Escape');expect(page.get_by_role('dialog')).to_have_count(0)
   page.get_by_role('button',name='Notificações',exact=False).click()
   page.get_by_role('dialog',name='Notificações',exact=True).wait_for()
   page.screenshot(path=str(folder/'notifications-1440.png'),full_page=False)
   audit('notifications')
   page.keyboard.press('Escape')
   page.context.set_offline(True);page.evaluate("window.dispatchEvent(new Event('offline'))")
   expect(page.get_by_text('Sem rede',exact=True)).to_be_visible()
   page.screenshot(path=str(folder/'offline-1440.png'),full_page=True)
   page.context.set_offline(False);page.evaluate("window.dispatchEvent(new Event('online'))")
   expect(page.locator('.studio-sync')).to_have_attribute('data-state','current')
   # Normal motion must leave navigation immediately actionable; reduced motion has no transforms.
   page.emulate_media(reduced_motion='no-preference')
   page.evaluate("""()=>{window.__motionFrames=new Promise(resolve=>{const intervals=[];let previous;function frame(time){if(previous!==undefined)intervals.push(time-previous);previous=time;if(intervals.length<90)requestAnimationFrame(frame);else resolve(intervals);}requestAnimationFrame(frame);});}""")
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click()
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Catálogo',exact=True).click()
   expect(page.get_by_role('heading',name='Catálogo',exact=True)).to_be_visible()
   assert page.locator('.studio-page-scene').count()==1
   frames=page.evaluate('async()=>await window.__motionFrames');ordered=sorted(frames)
   (folder/'motion-performance.json').write_text(json.dumps({'browser':'Headless Edge on this workstation; synthetic local API','frames':len(frames),'mean_ms':sum(frames)/len(frames),'p95_ms':ordered[int(len(ordered)*.95)],'over_50_ms':sum(frame>50 for frame in frames)},indent=2),encoding='utf8')
   page.emulate_media(reduced_motion='reduce');page.wait_for_timeout(250)
   assert page.locator('.studio-page-scene').evaluate("el=>getComputedStyle(el).transform")=='none'
   product=json.loads(Path('data/reference-details.json').read_text(encoding='utf8'))[0]
   page.evaluate("item=>{window.__qa.catalogItems=[{...item,id:'design-product',is_custom:true,unit_cost:25,price_pending:false,price_updated_at:'2026-11-28T12:00:00Z'}];window.dispatchEvent(new Event('tercis:workspace-refresh'));}",product)
   page.get_by_role('button',name='Ver informação de '+(product.get('reference') or product['code']),exact=True).click()
   product_dialog=page.get_by_role('dialog');expect(product_dialog).to_be_visible()
   page.wait_for_function("Array.from(document.querySelectorAll('.studio-dialog-overlay,.studio-dialog')).every(el=>Number(getComputedStyle(el).opacity)>.999)")
   for width in [1440,390]:
    page.set_viewport_size({'width':width,'height':1000 if width>640 else 844})
    page.screenshot(path=str(folder/f'product-details-{width}.png'),full_page=False);audit('product-details-'+str(width))
   page.keyboard.press('Escape');expect(page.get_by_role('dialog')).to_have_count(0)
   assert page.locator('.studio-dialog-overlay').evaluate_all("els=>els.every(el=>getComputedStyle(el).pointerEvents==='none')")
   page.set_viewport_size({'width':1440,'height':1000})
   page.evaluate("""()=>{
    const q=window.__qa;
    q.workspaceBudgets=['rascunho','pendente_aprovacao'].map((status,i)=>({id:'design-document-'+i,ref:'DSGN-0'+i,name:'Quadro geral de distribuição',organization_id:'org-a',company_id:'new-company',company:q.companies[0],created_by:'00000000-0000-4000-8000-000000000001',assigned_to:null,status,version:1,date:'2026-11-28',valid_until:'2026-12-28',created_at:'2026-11-28T12:00:00Z',include_tax:true,tax_rate:23,panels:[],commercial_document:{issuer_name:'Tercis Engenharia',issuer_address:'Aveiro',issuer_tax_id:'PT500000001',payment_terms:'30 dias'},items:[{id:'design-line-'+i,code:'PART',description:'Equipamento e instalação',quantity:2,unit_cost:400,margin:20,discount:0}]}));
    q.workspaceBudgets.forEach(b=>q.versions[b.id]=1);
   }""")
   sidebar=page.locator('aside.tercis-sidebar');sidebar.get_by_role('button',name='Orçamentos',exact=True).click()
   page.get_by_role('button',name='Abrir DSGN-00',exact=True).click()
   page.get_by_role('heading',name='Editar orçamento',exact=True).wait_for()
   for width in [1440,390]:
    page.set_viewport_size({'width':width,'height':1000 if width>640 else 844})
    page.screenshot(path=str(folder/f'quote-editor-{width}.png'),full_page=True);audit('quote-editor-'+str(width))
   page.get_by_role('button',name='Voltar',exact=True).click()
   page.set_viewport_size({'width':1440,'height':1000})
   page.get_by_role('button',name='Abrir DSGN-01',exact=True).click()
   page.get_by_role('heading',name='Fluxo de aprovação',exact=True).wait_for()
   for width in [1440,390]:
    page.set_viewport_size({'width':width,'height':1000 if width>640 else 844})
    page.screenshot(path=str(folder/f'quote-detail-{width}.png'),full_page=True);audit('quote-detail-'+str(width))
   page.get_by_role('button',name='Voltar',exact=True).click()
   page.set_viewport_size({'width':1440,'height':1000})
   page.evaluate("window.__qa.changeProfile({platform_admin:true})")
   page.get_by_role('heading',name='A tua plataforma',exact=True).wait_for()
   for width in [1440,390]:
    page.set_viewport_size({'width':width,'height':1000 if width>640 else 844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.screenshot(path=str(folder/f'platform-{width}.png'),full_page=True);audit('platform-'+str(width))
   if audits:
    (folder/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8')
    failures=[(r['state'],v['id'],len(v['nodes'])) for r in audits for v in r['violations']]
    assert not failures,failures
   assert not errors,errors
   print('PASS: 10 auth/state captures; live reader, protected editing, nested focus, command palette, notifications, offline reconnection and reduced motion')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
