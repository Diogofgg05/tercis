"""Actual React UI with controlled transport; PostgreSQL batch semantics tested separately."""
import os,re,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from recovery_pagination_phase30 import start

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        try:
            page=start(browser)
            errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
            page.evaluate("window.__qa.withBudgets=true;window.__qa.notesText='Technical context without quote reference';window.__qa.changeProfile({full_name:'Load notes directory'})")
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Mensagens',exact=True).click()
            page.get_by_role('button',name='Notas de orçamentos',exact=True).click()
            expect(page.get_by_role('log').get_by_text('Technical context without quote reference')).to_be_visible()
            expect(page.get_by_text('TERCIS / COMUNICAÇÃO',exact=True)).to_have_count(0)
            expect(page.get_by_role('heading',name='Notas de orçamentos',exact=True)).to_have_count(0)
            for label in ['Voltar ao painel','Propostas anteriores','Propostas seguintes','Notas anteriores','Notas mais recentes']:
                expect(page.get_by_role('button',name=label,exact=True)).to_have_count(0)
            search=page.get_by_role('searchbox',name='Pesquisar conversas')
            search.fill('QUOTE-A')
            expect(page.get_by_role('log').get_by_text('Technical context without quote reference')).to_be_visible()
            page.get_by_role('button',name='Ver proposta',exact=True).click()
            dialog=page.get_by_role('dialog',name='Orçamento QUOTE-A',exact=True)
            expect(dialog.get_by_role('heading',name='Current quote-a',exact=True)).to_be_visible()
            expect(dialog.get_by_role('heading',name='Itens do orçamento',exact=True)).to_be_visible()
            expect(page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')).to_have_count(0)
            expect(dialog.get_by_role('heading',name='Fluxo de aprovação',exact=True)).to_have_count(0)
            dialog.get_by_role('button',name='Fechar consulta',exact=True).click()
            expect(page.get_by_role('button',name='Notas de orçamentos',exact=True)).to_have_attribute('aria-pressed','true')
            expect(page.get_by_role('log').get_by_text('Technical context without quote reference')).to_be_visible()
            page.close()

            page=start(browser)
            rows=json.loads(Path('data/reference-details.json').read_text(encoding='utf-8'))+json.loads(Path('data/additional-components.json').read_text(encoding='utf-8'))
            page.evaluate("rows=>{window.__qa.catalogItems=rows.map((r,i)=>({...r,id:'existing-'+String(i).padStart(4,'0'),organization_id:'org-a',active:true,unit_cost:42,price_pending:false}));}",rows)
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Catálogo',exact=True).click()
            expect(page.locator('.catalog-metrics').get_by_text('64',exact=True)).to_be_visible()
            page.get_by_role('button',name='Biblioteca de fabricantes',exact=True).click()
            dialog=page.get_by_role('dialog',name='Biblioteca de fabricantes',exact=True)
            dialog.get_by_role('button',name='Preparar 500 novos componentes',exact=True).click()
            expect(dialog.get_by_label('Artigos preparados para registo').locator('p')).to_have_count(500)
            dialog.get_by_role('button',name='Registar os 500 componentes',exact=True).click()
            expect(dialog.get_by_text('500 novos componentes registados com custo por confirmar.',exact=True)).to_be_visible()
            assert page.evaluate('window.__qa.catalogItems.length')==564
            assert page.evaluate('window.__qa.catalogItems.slice(0,64).every(row=>row.unit_cost===42&&!row.price_pending)')
            dialog.get_by_role('button',name='Fechar',exact=True).click()
            expect(page.locator('.catalog-metrics').get_by_text('564',exact=True)).to_be_visible()
            expect(page.locator('.catalog-metrics').get_by_text('500',exact=True)).to_be_visible()
            page.evaluate("window.__qa.catalogItems.pop()")
            page.get_by_role('button',name='Atualizar catálogo',exact=True).click()
            expect(page.locator('.catalog-metrics').get_by_text('563',exact=True)).to_be_visible()
            assert not errors,errors
        finally:browser.close()
    print('PASS: compact message page, reference search retains notes, read-only modal consultation and return, 64 to 564 persisted components')

if __name__=='__main__':main()
