"""Production layout geometry and interactions; all transport data is synthetic."""
import json,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

VIEWPORTS=[(1920,1080),(1728,1117),(1440,900),(1366,768),(1280,800),(1024,768),(768,1024),(430,932),(390,844),(360,800)]

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/catalog/','/fonts/','/preview/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review')/os.environ.get('TERCIS_LAYOUT_PASS','refinement-layout');out.mkdir(parents=True,exist_ok=True)
 metrics=[];audits=[];errors=[];captures=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)))
   def nav(label):
    if page.evaluate('innerWidth')<1024:page.get_by_role('button',name='Abrir navegação',exact=True).click()
    page.locator('aside.tercis-sidebar').get_by_role('button',name=label,exact=True).click()
   def prepare():
    page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed_design_workspace(page)
    page.evaluate("""()=>{const q=window.__qa;
     q.catalogItems[0].specifications=Object.fromEntries(Array.from({length:24},(_,i)=>['Característica técnica '+(i+1),'Configuração e condições de utilização, 230/400 V AC — '+(i+1)]));
     q.catalogItems[1].description='Equipamento de proteção e automação industrial com uma designação extensa para montagem e monitorização de instalações';
     q.catalogItems[2].reference='REFERENCIA-TECNICA-MUITO-COMPRIDA-0123456789-ABCDEFGHIJKLMNOPQRSTUVWXYZ';
     q.catalogItems[3].price_pending=true;q.catalogItems[4].price_updated_at=null;q.catalogItems[5].unit_cost=99999999.99;
     q.workspaceBudgets[0].items[0].unit_cost=999999999.99;q.workspaceBudgets[0].items[0].quantity=999;
     q.contacts=['Alice Martins','Bruno Silva','Carolina Santos'].map((full_name,i)=>({id:'peer-'+i,full_name,organization_name:i===1?'Empresa parceira':'Tercis Engenharia',job_title:'Equipa comercial',external:i===1,avatar_url:''}));
     q.directMessages=Array.from({length:7},(_,i)=>({id:'proof-'+i,sender_id:i%2?'00000000-0000-4000-8000-000000000001':'peer-0',recipient_id:i%2?'peer-0':'00000000-0000-4000-8000-000000000001',body:['Precisamos de confirmar os equipamentos para a proposta.','Envio a documentação técnica.','Recebido. Vou rever a configuração.'][i%3],created_at:new Date(Date.UTC(2026,10,28+Math.floor(i/2),12)).toISOString(),read_at:null,attachment_path:i===1?'proof/file.pdf':null,attachment_name:i===1?'Ficha técnica.pdf':null}));q.changeProfile({full_name:'Revisão de proporções'});
    }""")
   def settle():
    page.evaluate('async()=>{await document.fonts.ready;for(let y=0;y<document.documentElement.scrollHeight;y+=innerHeight){scrollTo(0,y);await new Promise(r=>setTimeout(r,20));}scrollTo(0,0)}')
    page.wait_for_function('Array.from(document.images).filter(i=>i.getClientRects().length).every(i=>i.complete)')
   def audit(name):
    axe=Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')
    if not axe.exists():raise AssertionError('axe-core must be available for the requested visual audit')
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(axe))
    result=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}")
    audits.append({'state':name,**result})
   def capture(name,full=True):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(name,'horizontal overflow')
    page.screenshot(path=str(out/(name+'.png')),full_page=full);captures.append(name);audit(name)
   def collision(selector):
    boxes=page.locator(selector).evaluate_all('els=>els.filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {text:e.getAttribute("aria-label")||e.textContent,left:r.left,right:r.right,top:r.top,bottom:r.bottom}})')
    for i,a in enumerate(boxes):
     for b in boxes[i+1:]:assert min(a['right'],b['right'])-max(a['left'],b['left'])<=1 or min(a['bottom'],b['bottom'])-max(a['top'],b['top'])<=1,(selector,a,b)
   def dialog_geometry(name):
    measured=page.get_by_role('dialog').last.evaluate('''el=>{const r=el.getBoundingClientRect(),header=el.querySelector('.tercis-modal-header').getBoundingClientRect(),body=el.querySelector('.tercis-modal-body').getBoundingClientRect(),footer=el.querySelector('.tercis-modal-footer')?.getBoundingClientRect();return {width:r.width,height:r.height,top:r.top,bottom:r.bottom,left:r.left,right:r.right,viewport:innerHeight,footerGap:r.bottom-(footer||body).bottom,bodyTop:body.top,headerBottom:header.bottom,footerTop:footer?.top,bodyBottom:body.bottom};}''')
    metrics.append({'state':name,**measured});assert measured['left']>=-1 and measured['right']<=page.evaluate('innerWidth')+1 and measured['top']>=0 and measured['bottom']<=measured['viewport']+1,(name,measured)
    assert measured['footerGap']<=2 and measured['headerBottom']<=measured['bodyTop']+1,(name,measured)
    if measured['footerTop'] is not None:assert measured['bodyBottom']<=measured['footerTop']+1,(name,measured)
   for width,height in json.loads(os.environ['TERCIS_REFINEMENT_VIEWPORTS']) if os.environ.get('TERCIS_REFINEMENT_VIEWPORTS') else VIEWPORTS:
    page.set_viewport_size({'width':width,'height':height});prepare();nav('Catálogo');expect(page.locator('.product-card')).to_have_count(12);settle()
    cards=page.locator('.product-card').evaluate_all('''els=>els.map(el=>{const r=el.getBoundingClientRect(),f=el.querySelector('footer').getBoundingClientRect(),c=el.querySelector('.product-card-cost').getBoundingClientRect(),p=el.querySelector('.product-photo').getBoundingClientRect();return {top:r.top,height:r.height,bottom:r.bottom,footerTop:f.top,footerBottom:f.bottom,costBottom:c.bottom,costTop:c.top,photoHeight:p.height};})''')
    rows={}
    for card in cards:rows.setdefault(round(card['top']),[]).append(card);assert card['footerTop']-card['costBottom']<=1,('gap between cost and actions',width,card)
    for row in rows.values():
     assert max(c['height'] for c in row)-min(c['height'] for c in row)<=1,(width,row)
     assert max(c['footerBottom'] for c in row)-min(c['footerBottom'] for c in row)<=1,(width,row)
     assert max(c['photoHeight'] for c in row)-min(c['photoHeight'] for c in row)<=1,(width,row)
    metrics.append({'state':'catalog-'+str(width),'rows':len(rows),'cards':cards});capture('catalog-'+str(width))
    page.locator('.product-card-photo').first.click();expect(page.locator('.product-detail-drawer')).to_be_visible();dialog_geometry('product-overview-'+str(width));capture('product-'+str(width),False)
    page.get_by_role('button',name='Características',exact=True).click();dialog_geometry('product-specs-'+str(width));page.locator('.product-specification-list>div').last.scroll_into_view_if_needed();capture('product-specs-'+str(width),False)
    page.get_by_role('button',name='Documentos',exact=True).click();dialog_geometry('product-documents-'+str(width));page.keyboard.press('Escape')
    page.get_by_role('button',name='Lista de componentes',exact=True).click();assert page.locator('.product-card').first.is_visible()==(width<768);page.get_by_role('button',name='Galeria de componentes',exact=True).click()
    nav('Orçamentos');page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('heading',name='Editar orçamento',exact=True).wait_for()
    main=page.locator('.quote-composer-fields').bounding_box();rail=page.locator('.quote-editor-sidebar').bounding_box()
    if width>=1280:
     ratio=main['width']/(main['width']+rail['width']);assert .70<=ratio<=.79,(width,ratio,main,rail)
     metrics.append({'state':'editor-share-'+str(width),'primaryShare':ratio,'mainWidth':main['width'],'financialWidth':rail['width']})
    information=page.locator('.quote-information').bounding_box();commercial=page.locator('.quote-commercial-fields').bounding_box();assert abs(information['x']-commercial['x'])<=1,(width,'independent third column')
    collision('.quote-information-fields>.tercis-form-field');collision('.quote-editor-actions button')
    for selector in ['.quote-financial-total>strong','.quote-financial-lines dd']:
     assert page.locator(selector).evaluate_all('''els=>els.every(el=>{const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect().right<=el.closest('.quote-financial-summary').getBoundingClientRect().right-8&&range.getClientRects().length<=1;})'''),(width,selector,'money split or clipped')
    tax=page.locator('.quote-tax-field .tercis-form-label').bounding_box();control=page.locator('.quote-tax-field input').bounding_box();assert tax['height']<=25 and tax['x']+tax['width']<=control['x']-4,(width,tax,control)
    capture('editor-info-'+str(width));page.keyboard.press('Alt+i');capture('editor-items-'+str(width));page.get_by_role('button',name='Voltar',exact=True).click()
    nav('Mensagens');expect(page.locator('.chat-contact')).to_have_count(3);capture('chat-idle-'+str(width))
    page.locator('.chat-filters').get_by_role('button',name='Parceiros',exact=True).click();expect(page.locator('.chat-contact')).to_have_count(1);page.locator('.chat-filters').get_by_role('button',name='Equipa',exact=True).click();expect(page.locator('.chat-contact')).to_have_count(2);page.locator('.chat-filters').get_by_role('button',name='Todos',exact=True).click()
    page.locator('.chat-contact').first.click();expect(page.get_by_role('textbox',name='Mensagem',exact=True)).to_be_visible();expect(page.locator('.chat-day-divider')).to_have_count(4);collision('.chat-conversation-heading button');capture('chat-active-'+str(width))
    page.get_by_role('button',name='Informação da conversa',exact=True).click();expect(page.locator('.chat-context')).to_contain_text('Ficha técnica.pdf');dialog_geometry('chat-context-'+str(width));capture('chat-context-'+str(width),False);page.keyboard.press('Escape')
    print('PASS layout width '+str(width),flush=True)
   # Revoked contacts and an organization switch cannot restore a previous peer.
   page.evaluate("window.__qa.contacts=[];window.dispatchEvent(new Event('focus'))");expect(page.locator('.chat-contact')).to_have_count(0);expect(page.locator('.chat-resume')).to_have_count(0);expect(page.locator('.chat-message')).to_have_count(0);capture('chat-empty')
   page.evaluate("window.__qa.changeProfile({organization_id:'org-new'})");expect(page.locator('.chat-resume')).to_have_count(0)
   (out/'metrics.json').write_text(json.dumps(metrics,ensure_ascii=False,indent=2),encoding='utf8')
   (out/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8')
   failures=[(r['state'],v['id'],len(v['nodes'])) for r in audits for v in r['violations']]
   assert not failures,failures;assert not errors,errors
   (out/'result.json').write_text(json.dumps({'status':'pass','viewports':VIEWPORTS,'captures':captures,'browserErrors':errors,'violations':len(failures)},indent=2),encoding='utf8')
   print('PASS: proportional panels, card rows, financial rail, contact context and scoped restoration',flush=True)
  except Exception:
   page.screenshot(path=str(out/'failure.png'),full_page=True)
   (out/'failure-metrics.json').write_text(json.dumps(metrics,ensure_ascii=False,indent=2),encoding='utf8')
   (out/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8')
   raise
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
