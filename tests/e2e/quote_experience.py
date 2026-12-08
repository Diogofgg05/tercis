"""Actual editor/client UI with deterministic transport; real SQL is tested separately."""
import os,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def start(browser):
 page=browser.new_page(viewport={'width':1440,'height':1000})
 page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
 expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
 return page

def main():
 with sync_playwright() as pw:
  executable=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  browser=pw.chromium.launch(executable_path=executable,headless=True)
  errors=[];browser.on('page',lambda page:page.on('pageerror',lambda error:errors.append(str(error))))
  page=start(browser)
  page.evaluate("""() => {
    window.__qa.versions['quote-a']=10;
    window.__qa.saved['quote-a']={id:'quote-a',ref:'QUOTE-A',name:'Initial title',status:'rascunho',version:10,organization_id:'org-a',created_by:'00000000-0000-4000-8000-000000000001',company_id:null,assigned_to:null,created_at:'2026-11-24T12:00:00Z',date:'2026-11-24',valid_until:'2026-12-24',client_contact:'',client_email:'',sector:'Eletricidade',notes:'Original note',tax_rate:23,include_tax:false,budget_items:[{id:'line-1',code:'P1',description:'Switch',quantity:1,unit_cost:10,margin:20,discount:0}]};
  }""")
  page.get_by_role('button',name=re.compile('^Notificações')).click()
  page.get_by_role('dialog',name='Notificações',exact=True).get_by_role('button',name=re.compile('^QUOTE-A')).click()
  expect(page.get_by_role('region',name='Pendências antes da submissão')).to_have_count(0)
  name=page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')
  name.fill('')
  page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name=re.compile('^Artigos e serviços')).click()
  cost=page.get_by_label('Custo da linha P1',exact=True)
  cost.fill('')
  page.get_by_role('button',name='Guardar',exact=True).click()
  page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name=re.compile('^Artigos e serviços')).click()
  expect(cost).to_have_attribute('aria-invalid','true')
  expect(page.get_by_text('Artigo 1: confirme um custo de compra válido.',exact=True).last).to_be_visible()
  assert 'NaN' not in page.get_by_role('main').inner_text()
  cost.fill('11')
  expect(cost).to_have_attribute('aria-invalid','false')
  page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name='Visão geral',exact=True).click()
  if page.get_by_role('button',name='Mostrar resumo',exact=True).count():page.get_by_role('button',name='Mostrar resumo',exact=True).click()
  page.locator('summary').filter(has_text='Notas internas').click()
  name.fill('Local title')
  expect(page.get_by_text('Alterações por guardar',exact=True)).to_be_visible()
  page.wait_for_function("JSON.stringify(localStorage).includes('Local title')")
  page.get_by_role('button',name=re.compile('^Notificações')).click()
  expect(page.get_by_role('dialog',name='Notificações',exact=True).get_by_text('Rascunho em edição · Local title',exact=True)).to_be_visible()
  page.keyboard.press('Escape')
  page.evaluate("window.__qa.versions['quote-a']=11;window.__qa.saved['quote-a'].version=11;window.__qa.saved['quote-a'].name='Remote title';window.__qa.saved['quote-a'].notes='New server note'")
  page.get_by_role('button',name='Guardar',exact=True).click()
  dialog=page.get_by_role('dialog',name='Comparar alterações',exact=True)
  expect(dialog.get_by_text('Remote title',exact=True)).to_be_visible()
  expect(dialog.get_by_text('Local title',exact=True)).to_be_visible()
  page.set_viewport_size({'width':390,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  page.screenshot(path='.tools.local/quote-conflict-mobile.png',full_page=True)
  page.set_viewport_size({'width':1440,'height':1000})
  dialog.get_by_role('checkbox',name='Recuperar da minha cópia: Referência / assunto',exact=True).check()
  dialog.get_by_role('button',name='Preparar versão revista',exact=True).click()
  expect(name).to_have_value('Local title')
  expect(page.get_by_label('Observações internas',exact=True)).to_have_value('New server note')
  assert page.evaluate('window.__qa.saves.length')==1
  page.get_by_role('button',name='Guardar',exact=True).click()
  expect(page.get_by_text(re.compile('Guardado às.*confirmado no servidor'))).to_be_visible()
  assert page.evaluate('window.__qa.saves[1].p_budget.version')==11
  page.screenshot(path='.tools.local/quote-editor-checklist.png',full_page=True)
  name.fill('Recover this work')
  page.evaluate("window.__qa.versions['quote-a']=13;Object.assign(window.__qa.saved['quote-a'],{version:13,status:'aprovado',name:'Approved server title'})")
  page.get_by_role('button',name='Guardar',exact=True).click()
  dialog=page.get_by_role('dialog',name='Comparar alterações',exact=True)
  dialog.get_by_role('button',name='Recuperar como novo rascunho',exact=True).click()
  expect(name).to_have_value('Recover this work (cópia)')
  assert page.evaluate("window.__qa.saved['quote-a'].name")=='Approved server title'
  page.get_by_role('button',name='Guardar',exact=True).click()
  expect(page.get_by_text(re.compile('Guardado às.*confirmado no servidor'))).to_be_visible()
  assert page.evaluate("window.__qa.saves.at(-1).p_budget.id!=='quote-a'")
  page.close()

  for outcome,label in [('aceite','Aceitar proposta'),('rejeitado','Rejeitar proposta'),('pedido_alteracoes','Pedir alterações')]:
   page=start(browser)
   page.evaluate("""() => {
    window.__qa.versions['published']=4;
    window.__qa.clientFeed=[{id:'published',ref:'PUBLIC-1',name:'Published client quote',status:'enviado',version:4,company_id:'customer',company:{id:'customer',name:'Client company'},organization_id:'org-a',can_respond:true,date:'2026-11-24',valid_until:'2027-12-24',notes:'',client_contact:'',client_email:'',tax_rate:23,include_tax:false,items:[{id:'public-item',code:'REF-1',description:'Published product',quantity:1,unit_price:1200}]}];
    window.__qa.histories={published:[{key:'publication',kind:'publication',version:4,created_at:'2026-11-24T12:00:00Z',from_status:null,to_status:'enviado',reason:''}]};
    window.__qa.changeProfile({id:'client-person',role:'client',collaborator_type:'client',company_id:'customer'});
   }""")
   page.locator('aside.tercis-sidebar').get_by_role('button',name=re.compile('^Orçamentos')).click()
   expect(page.get_by_role('button',name='Published client quote',exact=True)).to_be_visible()
   page.evaluate('window.__qa.calls=[]')
   page.get_by_role('button',name='Published client quote',exact=True).click()
   dialog=page.get_by_role('dialog',name='Orçamento PUBLIC-1',exact=True)
   expect(dialog.get_by_role('region',name='Responder à proposta',exact=True)).to_be_visible()
   expect(dialog.get_by_text('Versão publicada · v4',exact=True)).to_be_visible()
   with page.expect_popup() as opened:dialog.get_by_role('button',name='Exportar PDF',exact=True).click()
   popup=opened.value;popup.wait_for_load_state()
   assert 'Published product' in popup.locator('body').inner_text()
   assert 'unit_cost' not in popup.content() and 'PRIVATE' not in popup.content()
   popup.close()
   dialog.get_by_role('button',name=label,exact=True).click()
   confirmation=page.get_by_role('dialog',name='Confirmar alteração de estado',exact=True)
   if outcome!='aceite':
    confirmation.get_by_role('button',name='Alterar estado',exact=True).click()
    expect(confirmation.get_by_text('Indique o motivo da resposta.',exact=True)).to_be_visible()
    confirmation.get_by_label('Motivo da resposta',exact=True).fill('Rever o prazo de entrega')
   confirmation.get_by_role('button',name='Alterar estado',exact=True).click()
   expect(dialog.get_by_text('Resposta confirmada e registada no servidor.',exact=True)).to_be_visible()
   expect(dialog.get_by_text('Visualização de consulta · versão 4',exact=True)).to_be_visible()
   if outcome!='aceite':expect(dialog.get_by_text('Rever o prazo de entrega',exact=True)).to_be_visible()
   expect(dialog.get_by_role('button',name='Aceitar proposta',exact=True)).to_have_count(0)
   assert not page.evaluate("window.__qa.calls.some(call=>call.table==='budgets')")
   assert page.evaluate("window.__qa.calls.filter(call=>call.rpc==='tercis_transition_quote').length")==1
   if outcome=='pedido_alteracoes':
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.screenshot(path='.tools.local/quote-client-response-mobile.png',full_page=True)
   page.close()
  assert not errors,errors
  browser.close()
 print('PASS checklist, local/server save states, conflict comparison, published PDF, three client responses and history')

if __name__=='__main__':main()
