import os,re,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
def main():
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  page=browser.new_page(viewport={'width':1440,'height':1000})
  page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
  expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
  page.evaluate("""()=>{
   window.__qa.companies=[{id:'example-client',name:'Fictional customer',is_example:true,active:true},{id:'real-client',name:'Real customer',is_example:false,active:true}];
   window.__qa.saved['quote-a']={id:'quote-a',ref:'QUOTE-A',name:'[Demonstração] Quadro',is_example:true,status:'rascunho',version:9,created_at:'2026-11-24',organization_id:'org-a',company_id:'example-client',assigned_to:null,created_by:'00000000-0000-4000-8000-000000000001',date:'2026-11-24',valid_until:'2027-12-24',notes:'',client_contact:'',client_email:'',tax_rate:23,include_tax:false,commercial_document:{issuer_name:'Issuer',issuer_tax_id:'PT500000001',issuer_address:'Street',payment_terms:'30 days'},budget_items:[{id:'line-a',code:'PART-A',description:'Switch',quantity:1,unit_cost:10,margin:20,discount:0}]};
   window.__qa.changeProfile({full_name:'Refresh customers'});
  }""")
  page.get_by_role('button',name=re.compile('^Notificações')).click()
  page.get_by_role('dialog',name='Notificações',exact=True).get_by_role('button',name=re.compile('^QUOTE-A')).click()
  page.get_by_role('button',name='Criar proposta real a partir deste exemplo',exact=True).click()
  expect(page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')).to_have_value('Quadro')
  expect(page.get_by_label('Selecionar cliente',exact=True).locator('option[value="example-client"]')).to_have_count(0)
  page.get_by_label('Selecionar cliente',exact=True).select_option('real-client')
  page.get_by_role('button',name=re.compile('^Itens')).click()
  cost=page.get_by_label('unit_cost de PART-A',exact=True)
  expect(cost).to_be_visible()
  cost.fill('1')
  expect(cost).to_be_visible()
  cost.fill('12')
  page.get_by_role('button',name='Guardar',exact=True).click()
  expect(page.get_by_text(re.compile('Guardado às.*confirmado no servidor'))).to_be_visible()
  assert page.evaluate("window.__qa.saves.at(-1).p_budget.company_id")=='real-client'
  assert page.evaluate("window.__qa.saves.at(-1).p_budget.id!=='quote-a'")
  assert page.evaluate("window.__qa.saved['quote-a'].is_example") is True
  page.get_by_role('button',name='Submeter para aprovação',exact=True).click()
  page.get_by_role('button',name='Confirmar estado',exact=True).click()
  expect(page.locator('.quote-title-line')).to_contain_text('Pendente de aprovação')
  browser.close()
 print('PASS real draft from example, real customer selection, confirmed costs and submission')
if __name__=='__main__':main()
