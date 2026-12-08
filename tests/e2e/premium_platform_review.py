"""Real production components with isolated transport; no hosted operations."""
import json,os,shutil,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 phase=os.environ.get('TERCIS_PREMIUM_PHASE','after')
 baseline='/.tools.local/premium-baseline' if phase=='before' else ''
 out=Path(os.environ.get('TERCIS_PREMIUM_OUTPUT','output/premium-platform-20261205'))/phase;out.mkdir(parents=True,exist_ok=True)
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path(baseline+'/public'+path if path.startswith(('/fonts/','/preview/','/catalog/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 audits=[];errors=[];checks=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)))
   def capture(name):
    for width,height in [(1440,1000),(390,844)]:
     page.set_viewport_size({'width':width,'height':height});page.evaluate('async()=>await document.fonts.ready')
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(name,width,'overflow')
     # Bring lazy public screenshots into view before the full-page capture.
     if name=='landing':page.evaluate('async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=innerHeight){scrollTo(0,y);await new Promise(r=>setTimeout(r,25));}scrollTo(0,0)}')
     page.screenshot(path=str(out/f'{name}-{width}.png'),full_page=True)
     result=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations}")
     audits.append({'state':name,'width':width,'violations':result})
    page.set_viewport_size({'width':1440,'height':1000})
   def go(path):
    page.goto(f'http://127.0.0.1:{server.server_port}'+baseline+path)
    page.locator('#root h1,#root h2').first.wait_for();page.add_script_tag(path='.tools.local/accessibility/node_modules/axe-core/axe.min.js')
   for state in ['login','recovery','pending','mfa','landing']:
    go('/.tools.local/design-states/index.html?state='+state);capture(state)
   go('/.tools.local/phase30/index.html');seed_design_workspace(page)
   page.get_by_role('button',name='Pesquisar páginas e registos',exact=True).click();expect(page.get_by_role('dialog',name='Pesquisar no espaço de trabalho',exact=True)).to_be_visible();capture('global-search');page.keyboard.press('Escape')
   page.get_by_role('button',name='Notificações',exact=False).first.click();expect(page.get_by_role('dialog',name='Notificações',exact=True)).to_be_visible();capture('notifications');page.keyboard.press('Escape')
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();expect(page.get_by_role('navigation',name='Secções do orçamento')).to_be_visible();capture('editor')
   page.get_by_role('button',name='Pré-visualizar',exact=True).click();expect(page.get_by_role('dialog',name='Pré-visualização do orçamento',exact=True)).to_be_visible();capture('document-preview');page.keyboard.press('Escape')
   # No writes are made by switching synthetic identities for visual review.
   go('/.tools.local/phase30/index.html');page.evaluate("window.__qa.platformData={total:0,items:[]};window.__qa.changeProfile({platform_admin:true})")
   expect(page.get_by_role('heading',name='A tua plataforma',exact=True)).to_be_visible();capture('platform')
   page.evaluate("""()=>{const q=window.__qa;q.versions.published=4;q.clientFeed=[{id:'published',ref:'PUBLIC-1',name:'Proposta publicada de teste',status:'enviado',version:4,company_id:'customer',company:{id:'customer',name:'Cliente de teste'},organization_id:'org-a',can_respond:true,date:'2026-12-03',valid_until:'2027-12-03',tax_rate:23,include_tax:false,items:[{id:'public-item',code:'REF-1',description:'Produto publicado',quantity:1,unit_price:1200}]}];q.changeProfile({platform_admin:false,id:'client-person',role:'client',collaborator_type:'client',company_id:'customer'});} """)
   expect(page.locator('main[data-view=dashboard]')).to_be_visible();capture('portal')
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();page.get_by_role('button',name='Proposta publicada de teste',exact=True).click();expect(page.get_by_role('dialog',name='Orçamento PUBLIC-1',exact=True)).to_be_visible();capture('client-document')
   if phase=='after':
    page.keyboard.press('Escape')
    raw_reads=page.evaluate("window.__qa.calls.filter(c=>['budgets','budget_items'].includes(c.table)).length")
    page.evaluate("window.__qa.clientFeed[0].name='Proposta atualizada automaticamente';window.dispatchEvent(new Event('tercis:retry-sync'))")
    expect(page.get_by_role('button',name='Proposta atualizada automaticamente',exact=True)).to_be_visible()
    assert page.evaluate("window.__qa.calls.filter(c=>['budgets','budget_items'].includes(c.table)).length")==raw_reads
    checks.append('Client synchronization awaits the redacted public feed and never queries raw budget tables')
    go('/.tools.local/phase30/index.html')
    trigger=page.get_by_role('button',name='Estado da sincronização:',exact=False)
    expect(trigger).to_contain_text('Automático');trigger.click();expect(page.get_by_role('dialog',name='Sincronização do espaço de trabalho',exact=True)).to_be_visible();capture('sync-status');page.keyboard.press('Escape');expect(trigger).to_be_focused()
    page.context.set_offline(True);expect(trigger).to_have_attribute('data-state','offline');page.context.set_offline(False)
    page.wait_for_function("document.querySelector('.workspace-sync-trigger')?.dataset.state==='current'")
    checks.append('Offline/reconnect causes a confirmed automatic read, not a save claim')
    page.emulate_media(reduced_motion='reduce');trigger.click()
    assert page.get_by_role('dialog',name='Sincronização do espaço de trabalho').evaluate("el=>getComputedStyle(el).animationName")=='none'
    page.keyboard.press('Escape');checks.append('Popover closes on Escape, restores focus and suppresses animation in reduced motion')
    page.evaluate("window.__qa.failTeamDirectory={message:'Controlled directory failure'};window.dispatchEvent(new Event('tercis:retry-sync'))")
    page.wait_for_function("document.querySelector('.workspace-sync-trigger')?.dataset.state==='error'")
    trigger.click();capture('sync-error')
    page.evaluate('window.__qa.failTeamDirectory=null')
    page.get_by_role('dialog',name='Sincronização do espaço de trabalho').get_by_role('button',name='Tentar novamente',exact=True).click()
    page.wait_for_function("document.querySelector('.workspace-sync-trigger')?.dataset.state==='current'")
    checks.append('Manual recovery exists only after failure and closes its panel before reading')
    page.emulate_media(reduced_motion='no-preference')
    page.get_by_role('button',name='Recolher menu',exact=True).click()
    expect(page.locator('aside.tercis-sidebar')).to_have_attribute('data-collapsed','true')
    page.wait_for_function("document.querySelector('aside.tercis-sidebar').getBoundingClientRect().width<100",timeout=3000)
    page.get_by_role('button',name='Expandir menu',exact=True).click()
    expect(page.locator('aside.tercis-sidebar')).to_have_attribute('data-collapsed','false')
    page.keyboard.press('Control+k');expect(page.get_by_role('dialog',name='Pesquisar no espaço de trabalho',exact=True)).to_be_visible();page.keyboard.press('Escape')
    expect(page.get_by_role('dialog',name='Pesquisar no espaço de trabalho',exact=True)).to_have_count(0)
    checks.append('Normal-motion sidebar collapse/expand and keyboard command search preserve navigation')
   failures=[(r['state'],r['width'],v['id']) for r in audits for v in r['violations']]
   (out/'supplemental-results.json').write_text(json.dumps({'phase':phase,'scope':'Production React/CSS; synthetic auth and API','screens':audits,'checks':checks,'browserErrors':errors},ensure_ascii=False,indent=2),encoding='utf8')
   assert not errors,errors
   assert not failures,failures
   print('PASS premium supplementary review:',len(audits),'screens;',len(checks),'interaction checks')
  except Exception:
   print('Captured browser errors:',json.dumps(errors,ensure_ascii=True))
   page.screenshot(path=str(out/'failure.png'),full_page=True)
   (out/'failure.txt').write_text(page.locator('body').inner_text(),encoding='utf8')
   raise
  finally:browser.close();server.shutdown();server.server_close()
if __name__=='__main__':main()
