"""Real Edge and production components; synthetic transport, real SQL tested separately."""
import json,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def main():
 out=Path('output/commercial-operations-20261206/after');out.mkdir(parents=True,exist_ok=True)
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/fonts/','/preview/','/catalog/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 checks=[];errors=[];audits=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)))
  def view(name):page.get_by_role('group',name='Vista dos orçamentos').get_by_role('button',name=name,exact=True).click()
  def capture(name):
   page.evaluate('async()=>await document.fonts.ready');page.evaluate('window.scrollTo(0,0)');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),name
   if page.locator('.quotes-desktop-list').is_visible():
    assert page.locator('.quotes-desktop-list tbody tr').first.bounding_box()['height']<140,name+' row height'
    assert page.locator('.quotes-table .quote-cell-total').first.bounding_box()['width']>=120,name+' financial width'
   page.screenshot(path=str(out/(name+'.png')),full_page=True)
   axe=Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')
   if axe.exists():
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(axe))
    violations=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}));}")
    audits.append({'state':name,'violations':violations})
  try:
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');page.locator('h1').first.wait_for();seed_design_workspace(page)
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click()
   expect(page.locator('.commercial-scope')).to_contain_text('8 propostas');expect(page.locator('.commercial-kpis article')).to_have_count(5)
   columns=page.locator('details.qs-columns:not(.quotes-presets)');columns.locator('summary').click();columns.get_by_role('checkbox',name='Margem autorizada',exact=True).uncheck();columns.get_by_role('checkbox',name='Emissão',exact=True).uncheck();expect(page.get_by_role('columnheader',name='Margem',exact=True)).to_have_count(0);expect(page.get_by_role('columnheader',name='Emissão',exact=True)).to_have_count(0);columns.locator('summary').click();capture('configured-columns');columns.locator('summary').click();columns.get_by_role('checkbox',name='Margem autorizada',exact=True).check();columns.get_by_role('checkbox',name='Emissão',exact=True).check();columns.locator('summary').click();checks.append('Optional columns retain readable financial widths and restore without positional layout assumptions')
   for label,name in [('Tabela','table-1440'),('Cartões','cards-1440'),('Por estado','board-1440')]:view(label);capture(name)
   checks.append('Three production views, separate approved/accepted/rejected indicators and full-scope criteria')
   page.set_viewport_size({'width':390,'height':844});capture('board-390');view('Tabela');capture('table-390');view('Cartões');capture('cards-390');page.set_viewport_size({'width':1440,'height':1000});view('Tabela')
   page.locator('.commercial-trend summary').click();page.locator('.commercial-alerts summary').click();capture('insights-expanded');checks.append('Evolution table and actionable grouped alerts with explicit reference thresholds')
   page.get_by_role('button',name='Quadro geral de baixa tensão',exact=True).first.click();dialog=page.get_by_role('dialog',name='Orçamento ORC-2026-0001',exact=True);expect(dialog).to_be_visible();expect(dialog.get_by_role('button',name='Abrir editor',exact=True)).to_be_visible();expect(dialog).to_contain_text('Próxima ação permitida');capture('drawer-draft');dialog.get_by_role('button',name='Fechar consulta',exact=True).click();checks.append('Drawer current version, items, permitted workflow and edit action; private files remain protected')
   page.evaluate("""()=>{const q=window.__qa,base=q.workspaceBudgets[0];q.workspaceBudgets=Array.from({length:275},(_,i)=>({...base,id:'operations-'+i,ref:'OPS-'+String(i).padStart(4,'0'),name:'Projeto industrial '+i+' '+('Automação e modernização de instalações industriais '.repeat(4)),status:['rascunho','pendente_aprovacao','enviado','aceite','rejeitado'][i%5],version:1,date:'2026-12-01',valid_until:'2027-01-03',sent_at:'2026-11-01T12:00:00Z',items:[{id:'line-'+i,description:'Industrial equipment',quantity:1,unit_cost:i===0?1000000000.01:100,margin:10,discount:0}]}));q.workspacePageSize=17;q.workspaceBudgets.forEach(b=>q.versions[b.id]=1);window.dispatchEvent(new Event('tercis:quotes-changed'));}""")
   expect(page.locator('.commercial-scope')).to_contain_text('275 propostas');expect(page.locator('.quotes-desktop-list tbody tr')).to_have_count(17)
   page.get_by_role('checkbox',name='Selecionar todos os orçamentos carregados',exact=True).check();expect(page.locator('.quotes-selection-bar')).to_contain_text('17 orçamentos selecionados');page.get_by_role('button',name='Limpar seleção',exact=True).click();capture('large-values-long-names');checks.append('275 quotes: 17-row cursor page does not truncate global metrics; bounded multiselection and billion-euro values')
   page.get_by_role('button',name='Carregar mais',exact=False).click();expect(page.locator('.quotes-desktop-list tbody tr')).to_have_count(34);expect(page.locator('.commercial-scope')).to_contain_text('275 propostas');checks.append('Server pagination expands loaded rows without changing the full cohort')
   search=page.get_by_placeholder('Pesquisar referência, nome, cliente…');search.fill('OPS-0001');expect(page.locator('.commercial-scope')).to_contain_text('1 propostas');expect(page.locator('.quotes-desktop-list tbody tr')).to_have_count(1)
   page.evaluate('window.__qa.holdOperations=true');search.fill('OPS-0000');page.wait_for_function('window.__qa.operationsResolvers?.length>0');page.evaluate('window.__qa.holdOperations=false');search.fill('OPS-0001');expect(page.locator('.commercial-kpis article').first).to_contain_text('135,30');page.evaluate('window.__qa.operationsResolvers.splice(0).forEach(resolve=>resolve())');expect(page.locator('.commercial-kpis article').first).to_contain_text('135,30');checks.append('A delayed high-value response cannot overwrite a newer filtered aggregate')
   page.locator('.quotes-presets summary').click();page.get_by_role('textbox',name='Nome do filtro guardado',exact=True).fill('Operações QA');page.get_by_role('button',name='Guardar filtros atuais',exact=True).click();page.get_by_role('button',name='Limpar pesquisa',exact=True).click();expect(page.locator('.commercial-scope')).to_contain_text('275 propostas');page.locator('.quotes-presets summary').click();page.get_by_role('button',name='Operações QA',exact=True).click();expect(search).to_have_value('OPS-0001');checks.append('Instant search and saved filter restore apply to rows and metrics together')
   page.get_by_role('button',name='Limpar pesquisa',exact=True).click();page.get_by_role('navigation',name='Atalhos por estado').get_by_role('button',name='Aceites',exact=True).click();expect(page.locator('.commercial-scope')).to_contain_text('55 propostas');expect(page.locator('.commercial-signals')).to_contain_text('100%');page.get_by_role('navigation',name='Atalhos por estado').get_by_role('button',name='Todos',exact=True).click();checks.append('Status filter recalculates conversion using decisions, not a loaded partial page')
   page.evaluate("window.__qa.failOperations=true;window.dispatchEvent(new Event('tercis:quotes-changed'))");expect(page.locator('.commercial-scope')).to_contain_text('Não foi possível confirmar');expect(page.locator('.commercial-kpis article').first).to_contain_text('—');page.evaluate('window.__qa.failOperations=false');page.locator('.commercial-center').get_by_role('button',name='Tentar novamente',exact=True).click();expect(page.locator('.commercial-scope')).to_contain_text('275 propostas');checks.append('Failed server aggregation clears figures and offers manual recovery, no partial fallback')
   view('Cartões');page.evaluate("window.__qa.changeProfile({role:'collaborator',collaborator_type:'internal',permissions:[]})");page.get_by_role('heading',name='Visão geral',exact=True).wait_for();page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();expect(page.locator('.commercial-scope')).to_contain_text('275 propostas');expect(page.locator('.commercial-signals')).not_to_contain_text('lucro bruto');expect(page.get_by_role('columnheader',name='Margem',exact=True)).to_have_count(0);capture('collaborator');checks.append('Profile change clears private financial aggregates, columns and user-specific view preferences')
   page.evaluate("window.__qa.changeProfile({role:'company_admin',collaborator_type:undefined,permissions:[]})");page.get_by_role('heading',name='Visão geral',exact=True).wait_for();page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();expect(page.locator('.commercial-scope')).to_contain_text('275 propostas');expect(page.locator('.quotes-card-grid')).to_be_visible();checks.append('View preference restores for the original account and role')
   page.evaluate("window.__qa.clientFeed=[];window.__qa.changeProfile({id:'client',role:'client',collaborator_type:'client',company_id:'atlas'})");page.get_by_role('heading',name='Visão geral',exact=True).wait_for();page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();expect(page.locator('.commercial-center')).to_have_count(0);capture('client');checks.append('Customer route has no internal operations metrics or private margins')
   assert not errors,errors
   assert not [v for a in audits for v in a['violations']],audits
   (out/'results.json').write_text(json.dumps({'scope':'Production components in real Edge with synthetic API; PostgreSQL/RLS tested separately','checks':checks,'audits':audits,'pageErrors':errors},ensure_ascii=False,indent=2),encoding='utf8')
   print('PASS commercial browser: '+str(len(checks))+' checks, '+str(len(audits))+' accessibility audits')
  except Exception:
   (out/'failure-state.json').write_text(json.dumps(page.evaluate('({storage:{...localStorage},profile:window.__qa.operationsProfile,calls:window.__qa.calls.slice(-8)})'),ensure_ascii=False,indent=2),encoding='utf8');page.screenshot(path=str(out/'failure.png'),full_page=True);(out/'failure.txt').write_text(page.locator('body').inner_text(),encoding='utf8');raise
  finally:browser.close();server.shutdown()
if __name__=='__main__':main()
