"""Production Quotation Studio, synthetic API transport, real Edge and keyboard."""
import json,os,threading,re,io,zipfile
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from design_fixtures import seed_design_workspace

def workbook():
 files={
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="BOM" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>referencia</t></is></c><c r="B1" t="inlineStr"><is><t>descricao</t></is></c><c r="C1" t="inlineStr"><is><t>quantidade</t></is></c><c r="D1" t="inlineStr"><is><t>custo</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>XLSX-QA</t></is></c><c r="B2" t="inlineStr"><is><t>Ensaio Excel</t></is></c><c r="C2"><v>0.125</v></c><c r="D2"><v>12.3456</v></c></row></sheetData></worksheet>'}
 data=io.BytesIO()
 with zipfile.ZipFile(data,'w',zipfile.ZIP_DEFLATED) as archive:
  for name,content in files.items():archive.writestr(name,content)
 return data.getvalue()

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith(('/catalog/','/preview/','/fonts/')) else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path(os.environ.get('TERCIS_STUDIO_OUTPUT','output/design-review/quotation-studio-3'));out.mkdir(parents=True,exist_ok=True)
 results=[];errors=[];audits=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)))
  def capture(name):
   if name=='panels-1440':
    identification=page.locator('.qs-panel-workspace .quote-panels').bounding_box()
    specifications=page.locator('.qs-panel-workspace .qs-panel-specs').bounding_box()
    assert identification['width']<=400 and specifications['x']>identification['x']+identification['width'],('Panel split layout was overridden',identification,specifications)
    fields=page.locator('.qs-panel-spec-body .tercis-form-field').evaluate_all('els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width};})')
    assert abs(fields[0]['y']-fields[1]['y'])<2 and fields[1]['x']>fields[0]['x'],('Panel fields should use two proportional columns',fields)
   page.screenshot(path=str(out/(name+'.png')),full_page=True)
   axe=Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')
   if axe.exists():
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(axe))
    audit=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}))};}")
    audits.append({'state':name,**audit})
  def tab(name):page.get_by_role('navigation',name='Secções do orçamento').get_by_role('button',name=name,exact=False).click()
  try:
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html');page.get_by_role('heading',name='Visão geral',exact=True).wait_for();seed_design_workspace(page)
   page.locator('aside.tercis-sidebar').get_by_role('button',name='Orçamentos',exact=True).click();expect(page.locator('.quotes-desktop-list tbody tr')).to_have_count(8);expect(page.locator('.commercial-center')).to_contain_text('8 propostas');capture('list-1440')
   page.locator('.quotes-header .qs-columns:not(.quotes-presets) summary').click();page.get_by_role('checkbox',name='Validade',exact=True).uncheck();expect(page.locator('.quotes-table thead')).not_to_contain_text('Validade');page.get_by_role('checkbox',name='Validade',exact=True).check();page.locator('.quotes-header .qs-columns:not(.quotes-presets) summary').click();results.append('Customizable list columns and complete authorized metrics')
   page.get_by_role('button',name='Abrir ORC-2026-0001',exact=True).click();page.get_by_role('heading',name='Quadro geral de baixa tensão',exact=True).wait_for();capture('overview-1440')
   customer=page.get_by_role('combobox',name='Selecionar cliente',exact=True);customer.click();page.locator('[data-tercis-select-popup] input').fill('500000001');expect(page.locator('[data-tercis-select-popup]')).to_contain_text('Atlas Engenharia');page.keyboard.press('Escape');results.append('Rich customer lookup by tax identifier')
   tab('Artigos e serviços');page.get_by_role('combobox',name='Componente do catálogo',exact=True).click();page.locator('[data-tercis-select-popup] input').fill('ABB');page.wait_for_timeout(450);capture('catalog-picker-1440');page.keyboard.press('Escape')
   page.get_by_role('checkbox',name='Selecionar linha PART-0',exact=True).check();page.get_by_role('textbox',name='Nome do novo grupo',exact=True).fill('Alimentação e proteção');page.get_by_role('button',name='Criar grupo com seleção',exact=True).click();expect(page.locator('.qs-group-row')).to_contain_text('Alimentação e proteção');results.append('Persistent groups and classified costs')
   page.get_by_role('spinbutton',name='Desconto da seleção (%)',exact=True).fill('5.1234');page.get_by_role('button',name='Aplicar',exact=True).click();page.keyboard.press('Control+s');page.wait_for_function("window.__qa.saves.some(s=>s.p_items?.[0]?.discount===5.1234&&s.p_budget.studio?.groups.length===1)");results.append('Bulk four-decimal edits save with group metadata')
   page.get_by_role('button',name='Mais ações de PART-0',exact=True).click();page.get_by_role('menuitem',name='Duplicar linha PART-0',exact=True).click();expect(page.locator('.qs-items-table tbody tr:not(.qs-group-row)')).to_have_count(2)
   page.get_by_role('button',name='Importar BOM',exact=True).click();dialog=page.get_by_role('dialog',name='Importar lista de materiais',exact=True)
   code=page.evaluate('window.__qa.catalogItems[0].code');csv=f'referencia;descricao;quantidade;custo\n{code};Componente confirmado;1,5;12,3456\nNOVA-QA;Serviço revisto;2;35,50\n{code};Segundo conjunto;1;12,3456'
   dialog.get_by_label('Ficheiro de lista de materiais',exact=True).set_input_files({'name':'BOM-QA.csv','mimeType':'text/csv','buffer':csv.encode()})
   for label,index in [('Referência / código *','0'),('Descrição','1'),('Quantidade *','2'),('Custo de compra','3')]:dialog.get_by_role('combobox',name=label,exact=True).select_option(index)
   dialog.get_by_role('button',name='Pesquisar correspondências',exact=True).click();expect(dialog.locator('.qs-bom-table tbody tr')).to_have_count(3);capture('bom-review-1440')
   expect(dialog.get_by_role('button',name='Importar 3 linhas',exact=True)).to_be_disabled()
   for check in dialog.get_by_role('checkbox',name='Confirmo referência e custo',exact=True).all():check.check()
   dialog.get_by_role('button',name='Importar 3 linhas',exact=True).click();expect(page.locator('.qs-items-table tbody tr:not(.qs-group-row)')).to_have_count(5);results.append('CSV mapping, exact matching, new and repeated references, explicit cost confirmation')
   page.get_by_role('button',name='Importar BOM',exact=True).click();excel=page.get_by_role('dialog',name='Importar lista de materiais',exact=True);excel.get_by_label('Ficheiro de lista de materiais',exact=True).set_input_files({'name':'BOM-QA.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':workbook()})
   for label,index in [('Referência / código *','0'),('Descrição','1'),('Quantidade *','2'),('Custo de compra','3')]:excel.get_by_role('combobox',name=label,exact=True).select_option(index)
   excel.get_by_role('button',name='Pesquisar correspondências',exact=True).click();expect(excel.get_by_role('textbox',name='Quantidade da linha 2',exact=True)).to_have_value('0,125');expect(excel.get_by_role('textbox',name='Custo da linha 2',exact=True)).to_have_value('12,3456');excel.get_by_role('checkbox',name='Confirmo referência e custo',exact=True).check();capture('xlsx-review-1440');excel.get_by_role('button',name='Importar 1 linhas',exact=True).click();expect(page.locator('.qs-items-table tbody tr:not(.qs-group-row)')).to_have_count(6);results.append('Actual XLSX quantities and four-decimal costs preserve precision')
   capture('items-1440');page.keyboard.press('Control+s');page.wait_for_function('window.__qa.saves.at(-1)?.p_items.length===6')
   page.get_by_role('button',name='Conjuntos de materiais',exact=True).click();sets=page.get_by_role('dialog',name='Conjuntos de materiais',exact=True);sets.get_by_role('textbox').fill('Alimentação industrial');sets.get_by_role('button',name='Guardar conjunto',exact=True).click();expect(sets).to_contain_text('Alimentação industrial');sets.get_by_role('button',name='Fechar',exact=True).click();results.append('Reusable personal material sets, without customer data')
   tab('Rentabilidade');page.get_by_role('spinbutton',name='Acréscimo sobre base (%)',exact=True).fill('80');page.get_by_role('spinbutton',name='Desconto (%)',exact=True).fill('10');assert not page.evaluate('window.__qa.saves.some(s=>s.p_items.every(i=>i.margin===80))');capture('profitability-1440');page.get_by_role('button',name='Aplicar cenário à proposta',exact=True).click();page.get_by_role('dialog').get_by_role('button',name='Aplicar condições',exact=True).click();page.keyboard.press('Control+s');page.wait_for_function('window.__qa.saves.at(-1).p_items.every(i=>i.margin===80&&i.discount===10)');results.append('Isolated simulation changes prices only after confirmation')
   tab('Quadros elétricos');page.get_by_role('button',name='Adicionar quadro',exact=True).click();page.get_by_role('spinbutton',name='Largura (mm)',exact=True).fill('600');page.get_by_role('spinbutton',name='Altura (mm)',exact=True).fill('800');expect(page.get_by_role('img',name=re.compile('Representação dimensional'))).to_be_visible();capture('panels-1440');results.append('Panel dimensions render only from declared measurements')
   page.keyboard.press('Control+s');page.wait_for_function('Object.keys(window.__qa.saves.at(-1).p_budget.studio.panel_specs).length===1')
   tab('Histórico');expect(page.get_by_role('heading',name='Comparar versões',exact=True)).to_be_visible();capture('history-1440');results.append('Stored revisions and two-version comparison')
   tab('Documentos');page.wait_for_timeout(300);capture('documents-1440')
   tab('Visão geral');page.get_by_role('button',name='Pré-visualizar',exact=True).click();preview=page.get_by_role('dialog',name='Pré-visualização do orçamento',exact=True);preview.get_by_role('combobox',name='Ampliação do documento',exact=True).select_option('125');capture('preview-125');preview.get_by_role('button',name='Fechar pré-visualização',exact=True).click()
   for width,height in [(1920,1080),(1440,900),(1366,768),(1280,800),(1024,768),(768,1024),(390,844),(360,800)]:
    page.set_viewport_size({'width':width,'height':height})
    for key,label in [('overview','Visão geral'),('items','Artigos e serviços'),('panels','Quadros elétricos'),('profitability','Rentabilidade'),('documents','Documentos'),('history','Histórico')]:
     tab(label);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(key,width);capture(key+'-'+str(width))
   # A submitted document must not accept edits or leave an unusable Save action.
   page.set_viewport_size({'width':1440,'height':900});tab('Quadros elétricos');page.get_by_role('textbox',name='Número de série do quadro 1',exact=True).fill('QA-STUDIO-SN');page.keyboard.press('Control+s');page.wait_for_function("window.__qa.saves.at(-1)?.p_budget.panels?.[0]?.serial_number==='QA-STUDIO-SN'")
   tab('Visão geral');submit=page.get_by_role('button',name='Submeter para aprovação',exact=True);expect(submit).to_be_enabled();submit.click();page.get_by_role('dialog',name='Confirmar alteração de estado',exact=True).get_by_role('button',name='Confirmar estado',exact=True).click();expect(page.get_by_role('button',name='Guardar',exact=True)).to_have_count(0);expect(page.get_by_role('textbox',name='Referência / assunto',exact=True)).to_have_count(0);capture('submitted-1440');results.append('Submission opens consultation without editable fields or Save action')
   # A real composer can be reviewed while external sending remains unconfigured.
   page.get_by_role('button',name='Voltar',exact=True).click();page.evaluate("window.__qa.workspaceBudgets[2].company.email='oficina@example.test'");page.get_by_role('button',name='Abrir ORC-2026-0003',exact=True).click();page.get_by_role('button',name='Preparar email',exact=True).click();email=page.get_by_role('dialog',name='Preparar envio da proposta',exact=True);email.get_by_role('textbox',name='Assunto',exact=True).fill('Proposta comercial para revisão');email.get_by_role('textbox',name='Mensagem',exact=True).fill('Segue a proposta para análise.');email.get_by_role('checkbox',name='Confirmei o destinatário e a versão da proposta.',exact=True).check();expect(email.get_by_role('button',name='Confirmar e colocar na fila',exact=True)).to_be_disabled();capture('email-composer-1440');page.set_viewport_size({'width':390,'height':844});capture('email-composer-390');assert not page.evaluate("window.__qa.calls.some(c=>['tercis_queue_studio_email','tercis_queue_quote_email'].includes(c.rpc))");results.append('Reviewed email composer never queues an email without configured sending')
   assert not errors,errors
   violations=[v for a in audits for v in a['violations']];assert not violations,violations
   (out/'results.json').write_text(json.dumps({'scope':'Production components, synthetic API, real Edge','checks':results,'audits':audits,'pageErrors':errors},ensure_ascii=False,indent=2),encoding='utf8')
   print('PASS Quotation Studio: '+str(len(results))+' functional checks, '+str(len(audits))+' accessibility audits, 8 viewports')
  except Exception:
   page.screenshot(path=str(out/'failure.png'),full_page=True);(out/'failure.json').write_text(json.dumps({'errors':errors,'audits':audits},ensure_ascii=False,indent=2),encoding='utf8');raise
  finally:browser.close();server.shutdown();server.server_close()
if __name__=='__main__':main()
