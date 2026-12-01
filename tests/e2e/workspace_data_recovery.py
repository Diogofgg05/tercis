"""Independent directory failures must not hide valid quotes or lose drafts."""
import os,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def main():
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('chromium'),headless=True)
  page=browser.new_page(viewport={'width':1440,'height':1000});errors=[]
  page.on('pageerror',lambda error:errors.append(str(error)))
  try:
   page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate("""()=>{const q=window.__qa;q.withBudgets=true;q.companies=[{id:'real-customer',name:'Cliente confirmado',active:true}];q.failCompanyDirectory={code:'42703',message:'column companies.merged_into_id does not exist'};q.failTeamDirectory={code:'42501',message:'permission denied'};q.changeProfile({full_name:'Directory failure proof'});}""")
   status=page.get_by_role('region',name='Estado dos dados de apoio')
   expect(status).to_contain_text('Clientes: carregamento indisponível')
   expect(status).to_contain_text('atualização da base de dados')
   expect(status).to_contain_text('Equipa: carregamento indisponível')
   expect(status).to_contain_text('permissões')
   expect(page.get_by_text('Falha ao carregar dados do Tercis.',exact=True)).to_have_count(0)
   side=page.locator('aside.tercis-sidebar')
   side.get_by_role('button',name='Orçamentos',exact=True).click()
   expect(page.locator('tbody')).to_contain_text('Current quote-a')
   page.evaluate('window.__qa.failCompanyDirectory=null;window.__qa.beforeRetry=window.__qa.calls.filter(c=>c.rpc==="tercis_company_team").length')
   status.get_by_role('alert').filter(has_text='Clientes:').get_by_role('button',name='Tentar novamente',exact=True).click()
   expect(status).not_to_contain_text('Clientes: carregamento indisponível')
   expect(status).to_contain_text('Equipa: carregamento indisponível')
   assert page.evaluate('window.__qa.beforeRetry===window.__qa.calls.filter(c=>c.rpc==="tercis_company_team").length')
   page.evaluate('window.__qa.failTeamDirectory=null')
   status.get_by_role('button',name='Tentar novamente',exact=True).click()
   expect(status).not_to_be_visible()
   expect(page.locator('tbody')).to_contain_text('Current quote-a')
   # A raw PostgREST object must become a specific, persistent list error.
   page.evaluate("window.__qa.failBudgetHydration={message:'Failed to fetch'};window.dispatchEvent(new Event('tercis:quotes-changed'))")
   expect(page.get_by_role('main')).to_contain_text('Verifique a ligação e tente novamente.')
   expect(page.locator('tbody tr')).to_have_count(0)
   page.evaluate('window.__qa.failBudgetHydration=null')
   page.get_by_role('button',name='Tentar novamente',exact=True).click()
   expect(page.locator('tbody')).to_contain_text('Current quote-a')
   # Retrying reference data in the editor must preserve all current edits.
   page.get_by_role('button',name='Novo orçamento',exact=True).click()
   title=page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')
   title.fill('Trabalho preservado durante recuperação')
   page.evaluate("window.__qa.failCompanyDirectory={message:'Failed to fetch'};window.__qa.changeProfile({full_name:'Retry during editing'})")
   expect(status).to_contain_text('Clientes: carregamento indisponível')
   page.evaluate('window.__qa.failCompanyDirectory=null')
   status.get_by_role('button',name='Tentar novamente',exact=True).click()
   expect(status).not_to_be_visible()
   expect(title).to_have_value('Trabalho preservado durante recuperação')
   assert not errors,errors
   print('PASS: independent directory errors, resource-specific retry, plain API failures, quote recovery and draft preservation')
  finally:browser.close()

if __name__=='__main__':main()
