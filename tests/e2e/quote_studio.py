"""Guided quote preparation and interactive catalog at desktop/mobile widths."""
import os,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def main():
 with sync_playwright() as pw:
  executable=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  browser=pw.chromium.launch(executable_path=executable,headless=True)
  page=browser.new_page(viewport={'width':1440,'height':1000})
  errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
  page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
  expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
  page.evaluate("""() => {
   window.__qa.organization={id:'org-a',name:'Tercis Engenharia',commercial_document:{issuer_name:'Tercis Engenharia',issuer_tax_id:'PT500000001',issuer_address:'Aveiro',payment_terms:'30 dias'}};
   window.__qa.companies=[{id:'client-a',name:'Atlântico Industrial',active:true,created_at:'2026-11-24'}];
   window.__qa.catalogItems=[{id:'part-a',code:'ABB-01',brand:'ABB',description:'Disjuntor modular S201',unit:'un',unit_cost:25,price_pending:false},{id:'part-b',code:'SCH-02',brand:'Schneider',description:'Contactor TeSys',unit:'un',unit_cost:55,price_pending:false}];
   window.__qa.changeProfile({full_name:'Studio test'});
  }""")
  page.get_by_role('button',name='Novo orçamento',exact=True).click()
  page.get_by_placeholder('Ex.: Quadro geral de baixa tensão').fill('Quadro elétrico · Atlântico')
  expect(page.get_by_label('Nome legal do emitente',exact=True)).to_have_value('Tercis Engenharia')
  assert page.get_by_label('Nome legal do emitente',exact=True).bounding_box()['height']<=36
  expect(page.locator('.quote-guide')).to_have_count(0)
  expect(page.locator('.quote-guide-issues')).to_have_count(0)
  page.get_by_label('Selecionar cliente',exact=True).select_option('client-a')
  page.get_by_role('button',name=re.compile('^Itens')).click()
  # The catalog is a named collection of real buttons, with native select parity.
  expect(page.locator('[aria-label="Sugestões do catálogo"]')).to_have_count(0)
  expect(page.locator('.quote-catalog-pagination')).to_have_count(0)
  page.get_by_role('combobox',name='Componente do catálogo').select_option('part-a')
  expect(page.get_by_role('combobox',name='Componente do catálogo')).to_have_value('part-a')
  page.get_by_role('button',name='Adicionar',exact=True).click()
  expect(page.get_by_text(re.compile('Guardado às.*confirmado no servidor'))).to_be_visible()
  assert page.evaluate("window.__qa.saves.at(-1).p_items[0].code")=='ABB-01'
  page.screenshot(path='.tools.local/quote-studio-desktop.png',full_page=True)
  page.get_by_role('button',name='Pré-visualizar',exact=True).click()
  expect(page.get_by_role('dialog',name='Pré-visualização do orçamento',exact=True)).to_be_visible()
  page.get_by_role('button',name='Fechar pré-visualização',exact=True).click()
  page.set_viewport_size({'width':390,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  page.screenshot(path='.tools.local/quote-studio-mobile.png',full_page=True)
  for width in [320,768,1920]:
   page.set_viewport_size({'width':width,'height':1000})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
  assert not errors,errors
  browser.close()
 print('PASS guided next actions, issuer autofill, catalog cards, automatic save, preview and mobile layout')

if __name__=='__main__':main()
