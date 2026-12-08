"""Shared metrics, badges, choices, real notifications and non-interactive tooltips."""
import json,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/catalog/','/preview/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review/workspace-polish-components');out.mkdir(parents=True,exist_ok=True)
 errors=[];audits=[];geometry=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');page.on('pageerror',lambda error:errors.append(str(error)))
   origin=f'http://127.0.0.1:{server.server_port}'
   def capture(name):
    page.evaluate('async()=>{await document.fonts.ready}')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),name
    if page.locator('.tc-metric').count():metric_contrast()
    page.screenshot(path=str(out/(name+'.png')),full_page=True)
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')))
    audit=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}")
    audits.append({'state':name,**audit})
   def nav(label):
    if page.evaluate('innerWidth')<1024:page.get_by_role('button',name='Abrir navegação',exact=True).click()
    page.locator('aside.tercis-sidebar').get_by_role('button',name=label,exact=True).click()
   def metric_contrast():
    # Gradient text can be reported as "incomplete" by axe. Check every stop.
    checks=page.locator('.tc-metric').evaluate_all('''cards=>{const rgb=s=>s.match(/[\\d.]+/g).slice(0,3).map(Number),lum=c=>c.map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);return cards.map(card=>{const value=card.querySelector('.tc-metric-value'),v=getComputedStyle(value),s=getComputedStyle(card),stops=s.backgroundImage.match(/rgba?\\([^)]+\\)/g)||[s.backgroundColor],f=lum(rgb(v.color));return {label:card.textContent,ratios:stops.map(stop=>{const b=lum(rgb(stop));return(Math.max(f,b)+.05)/(Math.min(f,b)+.05);}),minimum:parseFloat(v.fontSize)>=24?3:4.5};});}''')
    assert all(min(row['ratios'])>=row['minimum'] for row in checks),checks
   for width,height in [(1440,900),(1024,768),(390,844),(360,800)]:
    page.set_viewport_size({'width':width,'height':height});page.goto(origin+'/.tools.local/design-states/index.html?state=workspace');expect(page.locator('.tc-metric')).to_have_count(3);capture('components-'+str(width))
    group=page.get_by_role('group',name='Vista de teste',exact=True);table=group.get_by_role('button',name='Tabela',exact=True);cards=group.get_by_role('button',name='Cartões',exact=True)
    table.focus();page.keyboard.press('ArrowRight');expect(cards).to_be_focused();expect(page.get_by_label('Vista selecionada',exact=True)).to_have_text('table');page.keyboard.press('Enter');expect(page.get_by_label('Vista selecionada',exact=True)).to_have_text('cards');expect(cards).to_have_attribute('aria-pressed','true');page.keyboard.press('ArrowRight');expect(table).to_be_focused();expect(group.get_by_role('button',name='Reservado',exact=True)).to_be_disabled()
    action=page.get_by_role('button',name='Informação de teste',exact=True);action.focus();expect(page.get_by_role('tooltip')).to_be_visible();expect(action).to_be_focused();tip=page.get_by_role('tooltip').bounding_box();assert tip['x']>=-1 and tip['y']>=-1 and tip['x']+tip['width']<=width+1 and tip['y']+tip['height']<=height+1,(width,tip);geometry.append({'width':width,'tooltip':tip});capture('tooltip-'+str(width));page.keyboard.press('Escape');expect(page.get_by_role('tooltip')).to_have_count(0);expect(action).to_be_focused()
    action.click();expect(page.get_by_role('dialog',name='Contexto da ação',exact=True)).to_be_visible();page.keyboard.press('Escape');expect(action).to_be_focused();page.get_by_role('button',name='Nova mensagem',exact=False).click();expect(page.get_by_label('Última ação',exact=True)).to_have_text('Mensagem consultada')
    page.goto(origin+'/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed_design_workspace(page);expect(page.locator('.overview-metrics .tc-metric')).to_have_count(4);expect(page.locator('.overview-document .tc-badge')).to_have_count(7)
    nav('Orçamentos');more=page.get_by_role('button',name='Mais ações de ORC-2026-0001',exact=True);more.click();expect(page.get_by_role('menu',name='Ações de ORC-2026-0001',exact=True)).to_be_visible();page.keyboard.press('Escape');expect(more).to_be_focused()
    nav('Relatórios');expect(page.locator('.report-kpis .tc-metric')).to_have_count(4);page.locator('.report-kpis .tc-metric').first.click();expect(page.get_by_role('dialog',name='Documentos do relatório',exact=True)).to_be_visible();page.keyboard.press('Escape');metric=page.get_by_role('group',name='Métrica do gráfico',exact=True);metric.get_by_role('button',name='Valor (€)',exact=True).focus();page.keyboard.press('ArrowRight');page.keyboard.press('Enter');expect(metric.get_by_role('button',name='Quantidade',exact=True)).to_have_attribute('aria-pressed','true');capture('reports-'+str(width))
    page.get_by_role('button',name='Notificações',exact=False).first.click();expect(page.get_by_role('dialog',name='Notificações',exact=True)).to_be_visible();expect(page.locator('.tc-notification-item').first).to_be_visible();capture('notifications-'+str(width));page.keyboard.press('Escape')
   failures=[(row['state'],violation['id'],len(violation['nodes'])) for row in audits for violation in row['violations']]
   assert not failures,failures;assert not errors,errors
   (out/'result.json').write_text(json.dumps({'status':'pass','captures':len(audits),'browserErrors':errors,'violations':0,'checks':['shared badge tones and metrics','manual keyboard activation','disabled choice','tooltip focus and viewport','native action menu focus','report drill-down','authorized notification presentation']},indent=2),encoding='utf8')
   print('PASS: shared metrics, statuses, keyboard choices, tooltips, report actions and notifications',flush=True)
  except Exception:
   page.screenshot(path=str(out/'failure.png'),full_page=True);raise
  finally:
   (out/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8');(out/'geometry.json').write_text(json.dumps(geometry,indent=2),encoding='utf8');browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
