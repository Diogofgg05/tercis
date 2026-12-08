"""Real UI, controlled transport: batching, photo filters and editor refactor."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from recovery_pagination_phase30 import start


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'], headless=True)
        try:
            page = start(browser)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.evaluate("""() => {
                window.__qa.contacts=Array.from({length:501},(_,i)=>({id:'peer-'+i,full_name:'Contact '+i,organization_name:'Fixture company',job_title:'',avatar_url:'',external:false}));
                window.__qa.directMessages=[{id:'quiet-message',sender_id:'peer-500',recipient_id:'00000000-0000-4000-8000-000000000001',body:'Quiet conversation retained',created_at:'2020-01-01T00:00:00Z',read_at:null}];
                window.__qa.calls=[];
            }""")
            page.locator('aside.tercis-sidebar').get_by_role('button', name='Mensagens', exact=True).click()
            expect(page.get_by_text('501 contactos disponíveis', exact=True)).to_be_visible()
            expect(page.get_by_text('Quiet conversation retained', exact=True)).to_be_visible()
            assert page.evaluate("window.__qa.calls.filter(c=>c.rpc==='tercis_conversation_previews').length") == 3
            assert page.evaluate("window.__qa.calls.filter(c=>c.table==='tercis_direct_messages'&&c.filters.sender_id).length") == 0
            page.get_by_role('searchbox', name='Procurar contactos').fill('Contact 500')
            expect(page.locator('.chat-contacts > button')).to_have_count(1)
            page.close()

            page = start(browser)
            page.locator('aside.tercis-sidebar').get_by_role('button', name='Catálogo', exact=True).click()
            page.get_by_role('button', name='Biblioteca de fabricantes', exact=True).click()
            dialog = page.get_by_role('dialog', name='Biblioteca de fabricantes', exact=True)
            photos = json.loads(Path('data/product-photo-display.json').read_text(encoding='utf-8'))
            photo_filter = dialog.get_by_label('Filtrar fotografias da biblioteca')
            photo_filter.select_option('verified')
            expect(dialog.get_by_text(f'{len(photos)} resultados · sem preços de compra inventados', exact=True)).to_be_visible()
            dialog.get_by_label('Fabricante da biblioteca').select_option('Hager')
            expect(dialog.get_by_text('8 resultados · sem preços de compra inventados', exact=True)).to_be_visible()
            expect(dialog.locator('.manufacturer-library-grid article')).to_have_count(8)
            photo_filter.select_option('missing')
            expect(dialog.get_by_text('2 resultados · sem preços de compra inventados', exact=True)).to_be_visible()
            expect(dialog.locator('.manufacturer-library-grid article')).to_have_count(2)
            assert not errors, errors
        finally:
            browser.close()
    print('PASS: 501 contact previews in 3 RPCs, quiet conversation retained, verified/missing/Hager photo filters')


if __name__ == '__main__':
    main()
