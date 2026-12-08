"""Multiple electrical panels: persistence, validation, preview and mobile layout."""
import os, shutil, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

def main():
 with sync_playwright() as pw:
  executable=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  browser=pw.chromium.launch(executable_path=executable,headless=True)
  page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
  errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
  expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
  page.evaluate("""() => {
   window.__qa.organization={id:'org-a',name:'Tercis Engenharia',commercial_document:{issuer_name:'Tercis Engenharia',issuer_tax_id:'PT500000001',issuer_address:'Aveiro',payment_terms:'30 dias'}};
   window.__qa.companies=[{id:'client-a',name:'Atlântico Industrial',active:true,created_at:'2026-11-24'}];
   window.__qa.catalogItems=[{id:'part-a',code:'ABB-01',brand:'ABB',description:'Disjuntor modular S201',unit:'un',unit_cost:25,price_pending:false}];
   window.__qa.changeProfile({full_name:'Panels test'});
  }""")
  page.get_by_role('button',name='Novo orçamento',exact=True).click()
  page.get_by_placeholder('Ex.: Quadro geral de baixa tensão').fill('Instalação elétrica — quatro quadros')
  page.get_by_label('Selecionar cliente',exact=True).select_option('client-a')
  page.get_by_role('button',name='4 quadros',exact=True).click()
  expect(page.locator('.quote-panel-card')).to_have_count(4)
  track=page.get_by_role('region',name='Percorrer quadros',exact=True)
  expect(page.get_by_role('button',name='Quadro anterior',exact=True)).to_be_disabled()
  expect(page.get_by_role('button',name='Quadro seguinte',exact=True)).to_be_enabled()
  initial_height=page.locator('.quote-panels').bounding_box()['height']
  rows=page.locator('.quote-panel-card').evaluate_all('(cards)=>cards.map(card=>card.getBoundingClientRect().top)')
  assert max(rows)-min(rows)<1,rows
  page.get_by_role('button',name='Quadro seguinte',exact=True).click()
  expect(page.get_by_role('button',name='Quadro anterior',exact=True)).to_be_enabled()
  track.focus();track.press('Home')
  expect(page.get_by_role('button',name='Quadro anterior',exact=True)).to_be_disabled()
  track.press('End')
  expect(page.get_by_role('button',name='Quadro seguinte',exact=True)).to_be_disabled()
  track.press('ArrowLeft')
  expect(page.get_by_role('button',name='Quadro seguinte',exact=True)).to_be_enabled()
  page.get_by_role('button',name='Adicionar quadro',exact=True).click()
  expect(page.locator('.quote-panel-card')).to_have_count(5)
  expect(page.get_by_label('Número de série do quadro 5',exact=True)).to_be_in_viewport()
  assert abs(page.locator('.quote-panels').bounding_box()['height']-initial_height)<3
  page.get_by_role('button',name='Remover Quadro 5',exact=True).click()
  expect(page.locator('.quote-panel-card')).to_have_count(4)
  for i in range(1,5):page.get_by_label(f'Número de série do quadro {i}',exact=True).fill(f'QD-2026-00{i}')
  page.get_by_label('Número de série do quadro 4',exact=True).fill(' qd-2026-001 ')
  expect(page.get_by_text('Este número de série já está noutro quadro deste orçamento.',exact=True)).to_be_visible()
  page.get_by_label('Número de série do quadro 4',exact=True).fill('QD-2026-004')
  expect(page.get_by_text(re.compile('Guardado às.*confirmado no servidor'))).to_be_visible(timeout=15000)
  saved=page.evaluate('window.__qa.saves.at(-1).p_budget.panels')
  assert len(saved)==4 and len({p['id'] for p in saved})==4
  assert [p['serial_number'] for p in saved]==[f'QD-2026-00{i}' for i in range(1,5)]
  track.focus();track.press('Home')
  page.evaluate('window.scrollTo(0,0)')
  page.screenshot(path='.tools.local/quote-panels-desktop.png',full_page=True)
  page.get_by_role('button',name='Itens',exact=True).click()
  empty=page.locator('.quote-items-empty').bounding_box()
  text=page.get_by_text('Seleciona um artigo ou serviço acima para começar.',exact=True).bounding_box()
  icon=page.locator('.quote-empty-icon').bounding_box()
  assert abs(text['x']+text['width']/2-empty['x']-empty['width']/2)<2,(empty,text)
  group_top=min(text['y'],icon['y']);group_bottom=max(text['y']+text['height'],icon['y']+icon['height'])
  assert abs((group_top+group_bottom)/2-empty['y']-empty['height']/2)<2,(empty,text,icon)
  page.screenshot(path='.tools.local/quote-editor-items-empty.png',full_page=True)
  page.get_by_role('combobox',name='Componente do catálogo').select_option('part-a')
  page.get_by_role('button',name='Adicionar',exact=True).click()
  expect(page.get_by_text(re.compile('Guardado às.*confirmado no servidor'))).to_be_visible()
  page.get_by_role('button',name='Pré-visualizar',exact=True).click()
  preview=page.get_by_role('dialog',name='Pré-visualização do orçamento',exact=True)
  expect(preview).to_be_visible()
  for i in range(1,5):expect(preview.get_by_text(f'QD-2026-00{i}',exact=True)).to_be_visible()
  page.screenshot(path='.tools.local/quote-panels-preview.png',full_page=True)
  with page.expect_popup() as popup_info:preview.get_by_role('button',name='Exportar PDF',exact=True).click()
  popup=popup_info.value
  for i in range(1,5):expect(popup.get_by_text(f'QD-2026-00{i}',exact=True)).to_be_visible()
  popup.close()
  page.get_by_role('button',name='Fechar pré-visualização',exact=True).click()
  page.get_by_role('button',name='Dados',exact=True).click()
  page.emulate_media(reduced_motion='no-preference')
  page.get_by_role('button',name='Remover Quadro 4',exact=True).click()
  expect(page.locator('.quote-panel-card')).to_have_count(3)
  page.get_by_role('button',name='Adicionar quadro',exact=True).click()
  expect(page.locator('.quote-panel-card')).to_have_count(4)
  page.get_by_label('Número de série do quadro 4',exact=True).fill('QD-2026-004')
  assert abs(page.locator('.quote-panels').bounding_box()['height']-initial_height)<3
  page.emulate_media(reduced_motion='reduce')
  for width in [320,390,768,1920]:
   page.set_viewport_size({'width':width,'height':950})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
   rows=page.locator('.quote-panel-card').evaluate_all('(cards)=>cards.map(card=>card.getBoundingClientRect().top)')
   assert max(rows)-min(rows)<1,(width,rows)
   if width==390:
    track.focus();track.press('Home');track.press('ArrowRight')
    expect(page.get_by_role('button',name='Quadro anterior',exact=True)).to_be_enabled()
    assert abs(page.locator('.quote-panel-card').nth(1).bounding_box()['x']-track.bounding_box()['x'])<5
    track.press('Home')
    page.evaluate('window.scrollTo(0,0)')
    page.screenshot(path='.tools.local/quote-panels-mobile.png',full_page=True)
  assert not errors,errors
  browser.close()
 print('PASS horizontal panels, arrow/keyboard navigation, centered empty state, serial validation, save, PDF and responsive layout')

if __name__=='__main__':main()
