"""Quote workspace: real React rendering with deterministic, paged transport."""
import os,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def main():
 with sync_playwright() as pw:
  executable=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  browser=pw.chromium.launch(executable_path=executable,headless=True)
  page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
  errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
  page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
  expect(page.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible()
  page.evaluate("""() => {
   window.__qa.workspacePageSize=2;
   window.__qa.companies=[{id:'customer',name:'Atlântico Industrial',active:true,created_at:'2026-11-25'}];
   const names=['Instalação elétrica · Edifício Atlântico','Automação e controlo de acessos','Quadros de distribuição · Unidade Norte','Iluminação técnica · Piso 03','Manutenção preventiva · Fábrica Central','Proteção e monitorização industrial'];
   window.__qa.workspaceBudgets=names.map((name,i)=>({id:'workspace-'+i,ref:'ORC-2026-00'+(i+1),name,organization_id:'org-a',company_id:'customer',company:{id:'customer',name:'Atlântico Industrial'},assigned_to:null,created_by:'00000000-0000-4000-8000-000000000001',status:['rascunho','enviado','pendente_aprovacao','aceite','aprovado','pedido_alteracoes'][i],date:'2026-11-25',created_at:'2026-11-25T12:00:00Z',valid_until:'2026-12-05',include_tax:i%2===0,tax_rate:23,version:1,items:[{id:'line-'+i,description:name,quantity:i+1,unit_cost:500,margin:20,discount:0}]}));
   window.__qa.workspaceBudgets.forEach(b=>{window.__qa.versions[b.id]=b.version;b.commercial_document={issuer_name:'Tercis Engenharia',issuer_tax_id:'PT500000001',issuer_address:'Aveiro',payment_terms:'30 dias'};});
  }""")
  page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click()
  rows=page.locator('.quotes-desktop-list tbody tr')
  expect(rows).to_have_count(2)
  toggle=page.get_by_role('button',name='Filtros e ordenação',exact=True)
  expect(toggle).to_have_attribute('aria-expanded','false')
  expect(page.get_by_label('Filtrar por cliente',exact=True)).not_to_be_visible()
  toggle.click();expect(page.get_by_label('Filtrar por cliente',exact=True)).to_be_visible()
  toggle.click();expect(page.get_by_label('Filtrar por cliente',exact=True)).not_to_be_visible()
  trigger=page.get_by_role('button',name='Mais ações de ORC-2026-001',exact=True)
  trigger.focus();trigger.press('ArrowDown')
  expect(page.get_by_role('menuitem',name='Consultar ORC-2026-001',exact=True)).to_be_focused()
  page.keyboard.press('End');expect(page.get_by_role('menuitem',name='Eliminar ORC-2026-001',exact=True)).to_be_focused()
  page.keyboard.press('Escape');expect(trigger).to_be_focused()
  trigger.click();page.get_by_role('heading',name='Orçamentos',exact=True).click()
  expect(page.get_by_role('menu')).to_have_count(0)
  page.evaluate('window.__qa.failWorkspaceMore=true')
  page.get_by_role('button',name='Carregar mais orçamentos',exact=True).click()
  expect(page.get_by_role('alert').filter(has_text='página seguinte')).to_be_visible()
  expect(rows).to_have_count(2)
  page.evaluate('window.__qa.failWorkspaceMore=false')
  page.get_by_role('button',name='Tentar carregar mais',exact=True).click();expect(rows).to_have_count(4)
  page.get_by_role('button',name='Carregar mais orçamentos',exact=True).click();expect(rows).to_have_count(6)
  search=page.get_by_placeholder('Pesquisar referência, nome, cliente…')
  search.fill('sem-correspondência')
  expect(page.get_by_text('Nenhum resultado para estes filtros',exact=True)).to_be_visible()
  expect(page.get_by_text('Ainda não existem orçamentos',exact=True)).to_have_count(0)
  page.get_by_role('button',name='Limpar filtros',exact=True).first.click();expect(rows).to_have_count(2)
  page.get_by_role('button',name='A aprovar',exact=True).click();expect(rows).to_have_count(1)
  page.get_by_role('button',name='Remover filtro: Pendente de aprovação',exact=True).click()
  expect(rows).to_have_count(2)
  page.evaluate('window.__qa.workspacePageSize=100')
  page.evaluate("window.dispatchEvent(new Event('focus'))");expect(rows).to_have_count(6)
  page.evaluate('window.__qa.failWorkspace=true')
  search.fill('falha de pesquisa')
  expect(page.get_by_role('heading',name='Não foi possível carregar os orçamentos',exact=True)).to_be_visible()
  page.evaluate('window.__qa.failWorkspace=false;window.__qa.holdWorkspace=true')
  search.fill('')
  expect(page.get_by_text('A pesquisar orçamentos…',exact=True).last).to_be_visible()
  expect(page.get_by_text('Ainda não existem orçamentos',exact=True)).to_have_count(0)
  page.wait_for_function('window.__qa.workspaceResolvers?.length===1')
  page.evaluate('window.__qa.workspaceResolvers.shift()();window.__qa.holdWorkspace=false')
  expect(rows).to_have_count(6)
  page.screenshot(path='.tools.local/quotes-workspace-desktop.png',full_page=True)
  page.set_viewport_size({'width':390,'height':844})
  expect(page.locator('.quotes-mobile-list article')).to_have_count(6)
  page.get_by_role('button',name='Mais ações de ORC-2026-001',exact=True).click()
  menu=page.get_by_role('menu',name='Ações de ORC-2026-001',exact=True)
  expect(menu).to_be_visible()
  box=menu.bounding_box();assert box['x']>=8 and box['x']+box['width']<=382,box
  page.screenshot(path='.tools.local/quotes-menu-mobile.png')
  page.keyboard.press('Escape')
  page.screenshot(path='.tools.local/quotes-workspace-mobile.png',full_page=True)
  for width in [320,768,980,1440]:
   page.set_viewport_size({'width':width,'height':1000})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
  page.get_by_role('button',name='Abrir ORC-2026-003',exact=True).click()
  expect(page.get_by_role('heading',name='Fluxo de aprovação',exact=True)).to_be_visible()
  page.get_by_role('button',name='Aprovado',exact=True).click()
  page.get_by_role('dialog',name='Confirmar alteração de estado',exact=True).get_by_role('button',name='Alterar estado',exact=True).click()
  expect(page.get_by_role('button',name='Enviado',exact=True)).to_be_visible()
  page.get_by_role('button',name='Voltar',exact=True).click()
  expect(rows).to_have_count(6)
  page.evaluate("window.__qa.invalidClientFeed=true;window.__qa.changeProfile({id:'client',role:'client',collaborator_type:'client',company_id:'customer'})")
  page.wait_for_function("document.querySelector('main')?.dataset.view==='dashboard'")
  page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click()
  expect(page.get_by_role('heading',name='Não foi possível carregar os orçamentos',exact=True)).to_be_visible()
  expect(rows).to_have_count(0)
  search.fill('outra pesquisa')
  expect(page.get_by_role('heading',name='Não foi possível carregar os orçamentos',exact=True)).to_be_visible()
  expect(page.get_by_text('Nenhum resultado para estes filtros',exact=True)).to_have_count(0)
  page.evaluate('window.__qa.invalidClientFeed=false')
  page.get_by_role('button',name='Tentar novamente',exact=True).click()
  expect(page.get_by_text('Nenhum resultado para estes filtros',exact=True)).to_be_visible()
  assert not errors,errors
  browser.close()
 print('PASS paginated results, recoverable next-page errors, true filter state, accessible row menus, responsive layouts and invalid portal response')

if __name__=='__main__':main()
