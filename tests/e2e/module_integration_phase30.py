"""Actual app/components with explicitly controlled backend responses.
Does not certify deployed Supabase integration or perform remote writes.
"""
import os
import re
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def start(browser):
    page=browser.new_page(viewport={'width':1440,'height':950})
    page.goto(Path('.tools.local/phase30/index.html').resolve().as_uri())
    page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
    return page

def main():
    executable=os.environ.get('TERCIS_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium')
    assert executable,'Set TERCIS_BROWSER'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox'])
        errors=[];browser.on('page',lambda page:page.on('pageerror',lambda error:errors.append(str(error))))
        try:
            page=start(browser)
            page.evaluate("""window.__qa.holdHistory=true;window.__qa.catalogItems=['a','b'].map(id=>({id,code:id,description:'Item '+id,reference:id,brand:'Manufacturer',category:'Parts',sector:'Eletricidade',unit:'un',unit_cost:10,is_custom:true}));""")
            page.locator('aside.tercis-sidebar').get_by_role('button',name=re.compile('^Catálogo')).click()
            page.get_by_role('heading',name='Catálogo',exact=True).wait_for()
            page.locator('tr').filter(has_text='Item a').get_by_role('button',name='Ver ficha',exact=True).click()
            page.get_by_role('dialog').get_by_role('button',name=re.compile('Editar')).click()
            page.wait_for_function('window.__qa.historyResolvers.length===1')
            dialog=page.get_by_role('dialog',name='Editar artigo',exact=True)
            expect(dialog.get_by_text('A consultar histórico de preços…',exact=True)).to_be_visible()
            dialog.get_by_role('button',name='Fechar janela').click()
            page.locator('tr').filter(has_text='Item b').get_by_role('button',name='Ver ficha',exact=True).click()
            page.get_by_role('dialog').get_by_role('button',name=re.compile('Editar')).click()
            page.wait_for_function('window.__qa.historyResolvers.length===2')
            page.evaluate('window.__qa.historyResolvers.pop().finish()')
            expect(dialog.get_by_text(re.compile('History b'))).to_be_visible()
            page.evaluate('window.__qa.historyResolvers.shift().finish()')
            expect(dialog.get_by_text(re.compile('History a'))).to_have_count(0)
            expect(dialog.get_by_text(re.compile('History b'))).to_be_visible()
            dialog.get_by_role('button',name='Fechar janela').click()
            page.close()

            page=start(browser)
            page.evaluate("window.__qa.withBudgets=true;window.__qa.holdNotes=true;window.__qa.notesText='Old note';window.__qa.changeProfile({full_name:'Refreshed administrator'})")
            page.wait_for_function("window.__qa.calls.some(call=>call.table==='budgets'&&Array.isArray(call.filters.id))")
            page.locator('aside.tercis-sidebar').get_by_role('button',name=re.compile('^Mensagens')).click()
            page.get_by_role('button',name='Notas de orçamentos',exact=True).click()
            page.wait_for_function('window.__qa.noteResolvers.length===1')
            page.evaluate("window.__qa.holdNotes=false;window.__qa.notesText='Newest note';window.__qa.changeProfile({full_name:'Another profile refresh'})")
            expect(page.get_by_role('log').get_by_text('Newest note',exact=True)).to_be_visible()
            page.evaluate('window.__qa.noteResolvers.shift()()')
            expect(page.get_by_role('log').get_by_text('Newest note',exact=True)).to_be_visible()
            expect(page.get_by_text('Old note',exact=True)).to_have_count(0)
            page.close()

            # Each module must unmount on privilege/tenant change, including a
            # real open editor. No data/state from the prior workspace persists.
            for label,view in [('Clientes','companies'),('Catálogo','catalog'),('Equipa','team'),('Relatórios','reports'),('Definições','settings'),('Perfis e acessos','access'),('Mensagens','chat'),('Orçamentos','budgets')]:
                page=start(browser)
                page.locator('aside.tercis-sidebar').get_by_role('button',name=re.compile('^'+re.escape(label))).click()
                expect(page.locator('main[data-view="'+view+'"]')).to_have_count(1)
                page.evaluate("window.__qa.changeProfile({role:'client',collaborator_type:'client',organization_id:'org-b'})")
                expect(page.locator('main[data-view="dashboard"]')).to_have_count(1)
                expect(page.get_by_role('button',name='Novo orçamento',exact=True)).to_have_count(0)
                page.close()

            page=start(browser)
            page.evaluate('window.__qa.changeProfile({platform_admin:true})')
            page.get_by_role('heading',name='A tua plataforma',exact=True).wait_for()
            page.get_by_role('button',name='Utilizadores',exact=True).click()
            expect(page.get_by_role('alert')).to_contain_text('Resposta inválida da administração')
            assert page.get_by_text('A carregar…',exact=True).count()==0
            page.evaluate("window.__qa.platformData={total:1,items:[{id:'user',full_name:'Recovered user',email:'test@example.test',role:'collaborator',active:true,organization_name:'Company',created_at:'2026-11-19'}]}")
            page.get_by_role('textbox',name='Pesquisar registos da plataforma').fill('Recovered')
            page.get_by_role('button',name='Consultar utilizador').click()
            expect(page.get_by_role('dialog',name='Dados do utilizador').get_by_text('Recovered user',exact=True)).to_be_visible()
            assert errors==[],errors
        finally:browser.close()
    print('PASS: catalogue history race/loading, stale budget notes, context reset across eight modules, malformed admin response and recovery')

if __name__=='__main__':main()
