"""Automatic refresh preserves loaded windows; local recovery lives in notifications."""
import json,os,re,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect

def main():
 class Handler(SimpleHTTPRequestHandler):
  def translate_path(self,path):return super().translate_path('/public'+path if path.startswith('/catalog/') else path)
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 out=Path('output/design-review')/os.environ.get('TERCIS_NOTIFICATION_PASS','automatic-notifications');out.mkdir(parents=True,exist_ok=True)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(f'http://127.0.0.1:{server.server_port}/.tools.local/phase30/index.html')
   audits=[];axe=Path('.tools.local/accessibility/node_modules/axe-core/axe.min.js')
   def audit(name):
    if not axe.exists():return
    if not page.evaluate('Boolean(window.axe)'):page.add_script_tag(path=str(axe))
    result=page.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return {violations:r.violations,incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))};}")
    audits.append({'state':name,**result})
   page.get_by_role('heading',name='Visão geral',exact=True).wait_for()
   page.evaluate("""()=>{const q=window.__qa,user='00000000-0000-4000-8000-000000000001';
    const company={id:'automatic-client',name:'Cliente de verificação',organization_id:'org-a',active:true};q.companies=[company];
    q.workspaceBudgets=Array.from({length:230},(_,i)=>({id:'auto-'+String(i).padStart(3,'0'),ref:'AUTO-'+i,name:'Proposta automática '+i,organization_id:'org-a',company_id:company.id,company,created_by:user,status:'rascunho',version:1,date:'2026-11-28',valid_until:'2026-12-28',created_at:'2026-11-28T12:00:00Z',notes:'',panels:[],commercial_document:{},include_tax:false,items:[]}));
    q.workspaceBudgets.forEach(b=>q.versions[b.id]=1);q.changeProfile({full_name:'Atualização automática'});
    const scope={userId:user,organizationId:'org-a',demo:false};
    const copy={...q.workspaceBudgets[0],name:'Trabalho local recuperável'};
    const key='tercis:recovery:v1:'+encodeURIComponent(JSON.stringify([user,'org-a',false]))+':auto-000:old-window';
    localStorage.setItem(key,JSON.stringify({format:1,scope,writer:'old-window',updatedAt:'2026-11-28T12:00:00Z',baseVersion:1,budget:copy,key}));
    const otherKey='tercis:recovery:v1:'+encodeURIComponent(JSON.stringify([user,'org-b',false]))+':private:old-window';
    localStorage.setItem(otherKey,JSON.stringify({format:1,scope:{...scope,organizationId:'org-b'},writer:'old-window',updatedAt:'2026-11-28T12:00:00Z',baseVersion:1,budget:{...copy,organization_id:'org-b'},key:otherKey}));
    window.dispatchEvent(new Event('tercis:drafts-changed'));
   }""")
   # A pending local copy has no banner, link or recovery button in the page.
   expect(page.get_by_role('button',name=re.compile('^Recuperar rascunhos'))).to_have_count(0)
   expect(page.locator('main>section[aria-label="Recuperação de rascunhos"]')).to_have_count(0)
   def notifications():
    page.get_by_role('button',name=re.compile('^Notificações')).click()
    return page.get_by_role('dialog',name='Notificações',exact=True)
   dialog=notifications();expect(dialog.get_by_role('button',name=re.compile('^Recuperar rascunhos \\(1\\)'))).to_be_visible()
   expect(dialog.get_by_role('button',name='Atualizar',exact=True)).to_have_count(0)
   page.screenshot(path=str(out/'notifications-desktop.png'),full_page=False)
   audit('draft-notifications-desktop')
   dialog.get_by_role('button',name=re.compile('^Recuperar rascunhos')).click()
   recovery=page.get_by_role('dialog',name='Recuperar trabalho não guardado',exact=True)
   expect(recovery.get_by_role('button',name='Verificar e recuperar',exact=True)).to_have_count(1)
   recovery.get_by_role('button',name='Fechar janela',exact=True).click()
   expect(page.get_by_role('button',name=re.compile('^Notificações'))).to_be_focused()
   sidebar=page.locator('aside.tercis-sidebar');sidebar.get_by_role('button',name='Orçamentos',exact=True).click()
   rows=page.locator('.quotes-desktop-list tbody tr');expect(rows).to_have_count(100)
   page.get_by_role('button',name=re.compile('^Carregar mais')).click();expect(rows).to_have_count(200)
   page.evaluate("window.__qa.workspaceBudgets[150].name='Título confirmado automaticamente';window.dispatchEvent(new Event('focus'))")
   expect(rows).to_contain_text(['Título confirmado automaticamente']);expect(rows).to_have_count(200)
   expect(page.get_by_role('button',name=re.compile('^Carregar mais'))).to_be_visible()
   page.screenshot(path=str(out/'budgets-desktop.png'),full_page=False)
   # No ordinary refresh control survives on any main operational area.
   for label in ['Visão geral','Orçamentos','Catálogo','Relatórios','Clientes','Equipa','Mensagens','Definições']:
    sidebar.get_by_role('button',name=label,exact=True).click()
    expect(page.get_by_role('button',name=re.compile('^Atualizar(?: |$)'))).to_have_count(0)
   sidebar.get_by_role('button',name='Visão geral',exact=True).click()
   page.screenshot(path=str(out/'dashboard-desktop.png'),full_page=False)
   # The file library polls without a click/focus event and keeps older pages.
   sidebar.get_by_role('button',name='Orçamentos',exact=True).click()
   page.get_by_role('button',name='Abrir AUTO-0',exact=True).click()
   page.evaluate("""window.__qa.attachments=Array.from({length:120},(_,i)=>({id:'file-'+String(i).padStart(3,'0'),budget_id:'auto-000',file_name:'ficheiro-'+i+'.pdf',file_path:'auto-000/file-'+i,mime_type:'application/pdf',size_bytes:100,scan_status:'pending',created_at:'2026-11-28T12:00:00Z'}))""")
   page.get_by_role('button',name='Ficheiros e fotos',exact=True).click()
   files=page.locator('.attachment-library');file_rows=files.locator('.attachment-file-list>li');expect(file_rows).to_have_count(50)
   files.get_by_role('button',name='Carregar mais anexos',exact=True).click();expect(file_rows).to_have_count(100)
   page.evaluate("window.__qa.attachments[25].file_name='ficheiro-confirmado-automaticamente.pdf';window.__qa.attachments[25].scan_status='clean'")
   expect(files).to_contain_text('ficheiro-confirmado-automaticamente.pdf',timeout=18000);expect(file_rows).to_have_count(100)
   expect(files.get_by_role('button',name=re.compile('^Atualizar'))).to_have_count(0)
   page.screenshot(path=str(out/'files-desktop.png'),full_page=False)
   page.get_by_role('button',name='Voltar',exact=True).click()
   sidebar.get_by_role('button',name='Visão geral',exact=True).click()
   # Recovery remains reachable in the focused editor, also on a narrow phone.
   page.get_by_role('button',name='Novo orçamento',exact=True).click()
   page.get_by_placeholder('Ex.: Quadro geral de baixa tensão').fill('Rascunho do editor')
   page.set_viewport_size({'width':390,'height':844})
   dialog=notifications();expect(dialog).to_contain_text('Rascunho em edição · Rascunho do editor')
   expect(dialog.get_by_role('button',name=re.compile('^Recuperar rascunhos \\(1\\)'))).to_be_visible()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   assert dialog.locator('.notification-list').evaluate('el=>el.scrollWidth<=el.clientWidth+1'),'Clipped notification content'
   page.screenshot(path=str(out/'notifications-editor-mobile.png'),full_page=False)
   audit('draft-notifications-editor-mobile')
   dialog.get_by_role('button',name='Fechar janela',exact=True).click()
   expect(page.get_by_placeholder('Ex.: Quadro geral de baixa tensão')).to_have_value('Rascunho do editor')
   assert not errors,errors
   if audits:
    (out/'accessibility.json').write_text(json.dumps(audits,ensure_ascii=False,indent=2),encoding='utf8')
    assert not any(row['violations'] for row in audits),audits
   print('PASS: zero ordinary refresh controls, automatic 200-row budget window, 100-file polling without interaction, scoped recovery only in notifications and mobile editor without lost edits or clipped content')
  finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':main()
