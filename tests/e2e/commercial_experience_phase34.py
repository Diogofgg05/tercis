"""Real UI with local transport: issuer defaults, A4/SVG, files, photos and reports."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from recovery_pagination_phase30 import start,new_draft


def screenshot(page,name,width=1440):
    page.set_viewport_size({'width':width,'height':1000 if width>600 else 844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.screenshot(path=f'.tools.local/commercial-{name}-{width}.png',full_page=True)


def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['TERCIS_BROWSER'],headless=True)
        try:
            page=start(browser)
            # Headless export is driven by page.pdf below, not the native dialog.
            page.context.add_init_script('window.print=()=>{}')
            errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
            page.evaluate("""() => {
              window.__qa.organization={id:'org-a',name:'Tercis Engenharia, Lda.',commercial_document:{
                issuer_name:'Tercis Engenharia, Lda.',issuer_tax_id:'PT500000001',issuer_address:'Rua da Indústria 25, 3800-000 Aveiro',
                issuer_email:'comercial@example.test',payment_terms:'30 dias após adjudicação',public_notes:'Fornecimento conforme especificação técnica.'}};
              window.__qa.companies=[{id:'industrial-client',name:'Metalúrgica Atlântico, Lda.',tax_id:'PT500000099',email:'compras@example.test',address:'Zona Industrial 12',city:'Aveiro',country:'Portugal',active:true}];
              window.__qa.catalogItems=Array.from({length:8},(_,i)=>({id:'part-'+i,code:'ABB-S201-C'+(16+i),description:'Disjuntor modular · curva C · '+(16+i)+' A',
                reference:'2CDS251001R0'+i,brand:'ABB',category:'Proteção e comando',unit:'un',unit_cost:37.25,price_pending:false}));
              window.__qa.changeProfile({full_name:'Reload company and directory'});
            }""")
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Definições',exact=True).click()
            page.get_by_role('button',name='Empresa',exact=True).click()
            expect(page.get_by_label('Nome legal do emitente',exact=True)).to_have_value('Tercis Engenharia, Lda.')
            page.get_by_label('Email do emitente',exact=True).fill('propostas@example.test')
            page.get_by_role('button',name='Guardar dados da empresa',exact=True).click()
            expect(page.get_by_text('Dados da empresa guardados.',exact=False)).to_be_visible()
            assert page.evaluate('window.__qa.organization.commercial_document.issuer_email')=='propostas@example.test'
            screenshot(page,'company')

            page.locator('aside.tercis-sidebar').get_by_role('button',name=re.compile('^Orçamentos')).click()
            new_draft(page,'Quadro geral de baixa tensão — fornecimento e montagem')
            expect(page.get_by_label('Nome legal do emitente',exact=True)).to_have_value('Tercis Engenharia, Lda.')
            expect(page.get_by_label('NIF / VAT do emitente',exact=True)).to_have_value('PT500000001')
            expect(page.get_by_label('Email do emitente',exact=True)).to_have_value('propostas@example.test')
            page.get_by_label('Selecionar cliente',exact=True).select_option('industrial-client')
            expect(page.get_by_label('NIF / VAT do emitente',exact=True)).to_have_value('PT500000001')
            page.get_by_label('Nome legal do emitente',exact=True).fill('Identidade específica desta proposta')
            page.get_by_label('Email do emitente',exact=True).fill('')
            page.get_by_label('Condições de pagamento',exact=True).fill('40 dias após emissão')
            expect(page.get_by_label('Nome legal do emitente',exact=True)).to_have_value('Identidade específica desta proposta')
            expect(page.get_by_label('Email do emitente',exact=True)).to_have_value('')
            page.get_by_role('button',name='Usar dados da empresa',exact=True).click()
            expect(page.get_by_label('Nome legal do emitente',exact=True)).to_have_value('Tercis Engenharia, Lda.')
            expect(page.get_by_label('Email do emitente',exact=True)).to_have_value('propostas@example.test')
            page.get_by_label('Notas públicas da proposta',exact=True).fill('Disponibilidade a confirmar. <script>window.BAD=true</script>')
            page.get_by_label('Observações internas',exact=True).fill('PRIVATE_NEGOTIATION')
            page.get_by_role('button',name='Itens',exact=True).click()
            picker=page.get_by_role('combobox',name='Componente do catálogo',exact=True)
            for index in range(4):
                picker.select_option('part-'+str(index))
                page.get_by_role('button',name='Adicionar',exact=True).click()
            page.get_by_label('Incluir IVA na proposta',exact=True).check()
            page.get_by_role('button',name='Guardar',exact=True).click()
            expect(page.get_by_text('Guardado às',exact=False)).to_be_visible()
            page.get_by_role('button',name='Pré-visualizar',exact=True).click()
            dialog=page.get_by_role('dialog',name='Pré-visualização do orçamento',exact=True)
            expect(dialog.locator('.tercis-dialog-meta>div')).to_have_count(4)
            expect(dialog.get_by_role('img',name='Identidade de Tercis Engenharia, Lda.',exact=True)).to_be_visible()
            preview=dialog.locator('.quote-document')
            assert 'PRIVATE_NEGOTIATION' not in preview.inner_text()
            assert '37,25' not in preview.inner_text()
            assert page.evaluate('window.BAD') is None
            screenshot(page,'quote-preview')
            screenshot(page,'quote-preview',390)
            page.set_viewport_size({'width':1440,'height':1000})
            with page.expect_popup() as pending:
                dialog.get_by_role('button',name='Exportar PDF',exact=True).click()
            document=pending.value
            expect(document.locator('.document-brand')).to_contain_text('Tercis Engenharia, Lda.')
            assert document.locator('.quote-document').inner_text()==preview.inner_text()
            assert document.evaluate('window.BAD') is None
            output=Path('.tools.local/tmp/pdfs');output.mkdir(parents=True,exist_ok=True)
            document.pdf(path=str(output/'commercial-engineering.pdf'),format='A4',print_background=True)
            document.screenshot(path='.tools.local/commercial-print-a4.png',full_page=True)
            document.close()
            dialog.get_by_role('button',name='Fechar pré-visualização',exact=True).click()

            # A first confirmed save must unlock the same file library as an old quote.
            page.evaluate("""() => {
              const id=window.__qa.saves.at(-1).p_budget.id;
              window.__qa.attachments=[
                {id:'a4',file_name:'quadro-01.png',mime_type:'image/png',scan_status:'clean'},
                {id:'a3',file_name:'quadro-02.png',mime_type:'image/png',scan_status:'clean'},
                {id:'a2',file_name:'esquema-em-analise.pdf',mime_type:'application/pdf',scan_status:'pending'},
                {id:'a1',file_name:'ficha-tecnica.pdf',mime_type:'application/pdf',scan_status:'clean'}
              ].map(item=>({...item,budget_id:id,file_path:id+'/'+item.id,size_bytes:245760,created_at:'2026-11-23T12:00:00Z'}));
            }""")
            page.evaluate('bytes=>{window.__qa.photoBytes=bytes}',list(Path('public/catalog/abb-s201-540.png').read_bytes()))
            page.get_by_role('button',name='Ficheiros e fotos',exact=True).click()
            library=page.locator('.attachment-library')
            expect(library.locator('.attachment-file-list>li')).to_have_count(4)
            expect(library.locator('input[type=file]')).to_have_count(1)
            screenshot(page,'files')
            screenshot(page,'files',390)
            page.set_viewport_size({'width':1440,'height':1000})
            library.get_by_role('button',name='Documentos 2',exact=True).click()
            expect(library.locator('.attachment-file-list>li')).to_have_count(2)
            pending_file=library.locator('.attachment-file-list>li').filter(has_text='esquema-em-analise.pdf')
            expect(pending_file.get_by_role('button',name='Descarregar',exact=True)).to_be_disabled()
            library.get_by_role('searchbox',name='Pesquisar anexos carregados',exact=True).fill('ficha')
            expect(library.locator('.attachment-file-list>li')).to_have_count(1)
            library.get_by_role('searchbox',name='Pesquisar anexos carregados',exact=True).fill('')
            page.get_by_role('button',name='Ver galeria',exact=False).click()
            page.get_by_role('button',name='Ver fotografia quadro-01.png',exact=True).click()
            photo=page.get_by_role('dialog',name='quadro-01.png',exact=True)
            expect(photo.locator('.tercis-dialog-meta>div')).to_have_count(4)
            screenshot(page,'photo')
            photo.get_by_role('button',name='Fotografia seguinte',exact=True).click()
            expect(page.get_by_role('dialog',name='quadro-02.png',exact=True)).to_be_visible()
            assert all('/a2' not in name for name in page.evaluate('window.__qa.downloads'))
            page.keyboard.press('Escape')
            expect(page.get_by_role('dialog')).to_have_count(0)
            assert page.evaluate('document.body.style.overflow')!='hidden'

            page.get_by_role('button',name='Voltar',exact=True).click()
            page.locator('aside.tercis-sidebar').get_by_role('button',name='Relatórios',exact=True).click()
            expect(page.get_by_text('Sem propostas neste período',exact=True)).to_be_visible()
            expect(page.locator('.report-month-chart')).to_have_count(0)
            screenshot(page,'reports-empty')
            # Keep the historical fixture independent from the current month.
            page.get_by_role('combobox',name='Período',exact=True).select_option('custom')
            page.get_by_label('Data inicial do relatório',exact=True).fill('2026-06-01')
            page.get_by_label('Data final do relatório',exact=True).fill('2026-11-30')
            page.evaluate("""() => {
              window.__qa.reportSummary={count:12,value:24600,client_count:1,
                months:['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11'].map((key,i)=>({key,count:2,value:1600+i*1000})),
                by_status:[{status:'rascunho',count:3,value:4200},{status:'enviado',count:5,value:10200},{status:'aceite',count:4,value:10200}],
                by_company:[{company_id:'industrial-client',count:12,value:24600}]};
            }""")
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            expect(page.locator('.report-kpis')).to_contain_text('24')
            expect(page.get_by_role('heading',name='Evolução mensal',exact=True)).to_be_visible()
            screenshot(page,'reports')
            screenshot(page,'reports',390)
            assert not errors,errors
        finally:
            browser.close()
    print('PASS: company profile save and autofill, protected edits, SVG/A4 document and PDF parity, first-save attachments, file filters, private photo navigation, compact empty/populated reports and responsive modals')


if __name__=='__main__':
    main()
