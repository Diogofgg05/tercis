"""Render real before/after captures in review frames; source PNGs are untouched."""
import argparse,json,os,re,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--prefix',default='workspace-polish');args=parser.parse_args()
 assert re.fullmatch(r'[a-z0-9-]+',args.prefix)
 root=Path(__file__).resolve().parents[1];os.chdir(root)
 class Handler(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 origin=f'http://127.0.0.1:{server.server_port}';out=root/'docs/assets/ui-refinement';out.mkdir(parents=True,exist_ok=True)
 shots=[('dashboard','Visão geral',1440,1100),('reports','Relatórios',1440,1100),('team','Equipa no telemóvel',390,844)]
 files=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless=True)
  try:
   page=browser.new_page(viewport={'width':1680,'height':1200},device_scale_factor=1)
   for key,title,width,height in shots:
    page.set_viewport_size({'width':1680 if width>500 else 940,'height':1200})
    columns=''.join(f'<figure><figcaption>{label}</figcaption><div style="aspect-ratio:{width}/{height}"><img src="{origin}/output/design-review/{folder}/{key}-{width}.png"></div></figure>' for label,folder in [('Antes',args.prefix+'-before'),('Depois',args.prefix)])
    page.set_content(f'''<html lang="pt"><style>@font-face{{font-family:Manrope;src:url('{origin}/public/fonts/manrope-variable.ttf')}}*{{box-sizing:border-box}}body{{margin:0;padding:24px;background:#edf1f7;color:#1d2b3d;font:14px Manrope,system-ui}}header{{margin-bottom:20px}}h1{{font-size:26px;letter-spacing:-.04em;margin:8px 0}}p{{font-size:12px;color:#536479;margin:8px 0}}main{{display:grid;grid-template-columns:1fr 1fr;gap:20px}}figure{{margin:0;background:white;border:1px solid #d8e0ea;border-radius:12px;overflow:hidden}}figcaption{{padding:14px 18px;font-weight:700;font-size:15px;border-bottom:1px solid #d8e0ea}}figure div{{overflow:hidden;background:#f3f5f8}}img{{display:block;width:100%;height:auto}}</style><header><small>TERCIS / REVISÃO LOCAL</small><h1>{title}</h1><p>Componentes reais com dados ilustrativos · mesma preparação dos dados · originais preservados na galeria local</p></header><main>{columns}</main></html>''')
    page.evaluate('async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images).map(image=>image.decode()))}')
    destination=out/(args.prefix+'-'+key+'.png');page.screenshot(path=str(destination),full_page=True);files.append(str(destination.relative_to(root)))
  finally:browser.close();server.shutdown();server.server_close()
 print(json.dumps({'files':files},ensure_ascii=False))

if __name__=='__main__':main()
