"""Save reconciliation, in-flight edits and read-only approval workflow."""
import os, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

def main():
 with sync_playwright() as pw:
  executable=os.environ.get('TERCIS_BROWSER') or shutil.which('chromium') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  browser=pw.chromium.launch(executable_path=executable,headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
   page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate("""()=>{
    const q=window.__qa;
    q.companies=[{id:'company-a',name:'Cliente A',active:true}];
    q.workspaceBudgets=[{id:'financial-quote',ref:'FINANCIAL',name:'Precisão financeira',organization_id:'org-a',company_id:'company-a',company:{id:'company-a',name:'Cliente A'},created_by:'00000000-0000-4000-8000-000000000001',assigned_to:null,status:'rascunho',version:1,date:'2026-11-28',valid_until:'2026-12-28',created_at:'2026-11-28T12:00:00Z',include_tax:false,tax_rate:23,notes:'',client_contact:'',client_email:'',panels:[],commercial_document:{issuer_name:'Emitente',issuer_tax_id:'PT500000001',issuer_address:'Lisboa',payment_terms:'30 dias'},items:[{id:'line-a',code:'A',description:'Produto de precisão',quantity:100,unit_cost:100,margin:12.3456,discount:0}]}];
    q.versions['financial-quote']=1;
   }""")
   page.locator('aside').get_by_role('button',name='Orçamentos',exact=True).click()
   page.get_by_role('button',name='Abrir FINANCIAL',exact=True).click()
   page.locator('.quote-editor-tabs button').nth(1).click()
   row=page.locator('.quote-items-scroll tbody tr').first
   expect(row).to_contain_text('11 234,56'.replace(' ','\xa0'))
   # A post-commit read supplies the actual persisted values, even if adjusted
   # by a server trigger or an older installation's numeric column scale.
   page.evaluate('window.__qa.holdQuote=true')
   page.get_by_role('button',name='Guardar',exact=True).click()
   page.wait_for_function('window.__qa.quoteResolvers.length===1')
   page.evaluate("window.__qa.saved['financial-quote'].budget_items[0].margin=12.34;window.__qa.quoteResolvers.shift()();window.__qa.holdQuote=false")
   row.locator('summary').click()
   expect(page.get_by_label('margin de A',exact=True)).to_have_value('12.34')
   # Editing during the write must retain that newer draft and its dirty flag.
   page.get_by_label('margin de A',exact=True).fill('15.1234')
   page.evaluate('window.__qa.holdSave=true')
   page.get_by_role('button',name='Guardar',exact=True).click()
   page.wait_for_function('window.__qa.saveResolvers.length===1')
   page.locator('.quote-editor-tabs button').nth(0).click()
   name=page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')
   name.fill('Alteração durante gravação')
   page.evaluate('window.__qa.saveResolvers.shift()();window.__qa.holdSave=false')
   expect(name).to_have_value('Alteração durante gravação')
   expect(page.get_by_text('Alterações por guardar',exact=True)).to_be_visible()
   expect(page.get_by_role('button',name='Guardar',exact=True)).to_be_enabled()
   page.get_by_role('button',name='Guardar',exact=True).click()
   expect(page.get_by_role('button',name='Submeter para aprovação',exact=True)).to_be_enabled()
   page.get_by_role('button',name='Submeter para aprovação',exact=True).click()
   page.get_by_role('dialog',name='Confirmar alteração de estado',exact=True).get_by_role('button',name='Confirmar estado',exact=True).click()
   expect(page.get_by_role('heading',name='Fluxo de aprovação',exact=True)).to_be_visible()
   expect(name).to_have_count(0)
   expect(page.get_by_role('button',name='Aprovado',exact=True)).to_be_enabled()
   # Returning to draft restores editing instead of stranding the user in view.
   page.get_by_role('button',name='Pedido de alterações',exact=True).click()
   dialog=page.get_by_role('dialog',name='Confirmar alteração de estado',exact=True)
   dialog.locator('textarea').fill('Rever a proposta')
   dialog.get_by_role('button',name='Alterar estado',exact=True).click()
   expect(name).to_be_editable()
   print('PASS: confirmed server prices, in-flight edits, four decimal percentages and approval read-only state')
  finally:browser.close()

if __name__=='__main__':main()
