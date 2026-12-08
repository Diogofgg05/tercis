"""Print the actual shared template, then inspect every rendered PDF page."""
import os,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as fitz

def main():
 output=Path('.tools.local/pdf-qa')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('TERCIS_BROWSER') or shutil.which('chromium'),headless=True)
  try:
   for count in [0,12,60]:
    page=browser.new_page(viewport={'width':1440,'height':1000})
    page.goto((output/f'proposta-{count}.html').resolve().as_uri())
    page.pdf(path=str(output/f'proposta-{count}.pdf'),prefer_css_page_size=True,print_background=True)
    doc=fitz.open(output/f'proposta-{count}.pdf')
    texts=[p.get_text() for p in doc]
    content='\n'.join(texts)
    assert 'PRIVATE_' not in content
    assert 'QBT-2026-0006' in content
    assert 'PT501234567' in content and 'compras@example.test' in content
    assert content.count('TOTAL')==1
    for i in range(count):assert re.search(r'REF-'+str(i+1)+r'\b',content),(count,i)
    for index,p in enumerate(doc):
     text=texts[index]
     assert f'Página {index+1} / {len(doc)}' in text,(count,index,text[-200:])
     assert len(text.strip())>80,'Blank or near-blank page'
     if index and 'REF-' in text:assert 'DESCRIÇÃO' in text,'Missing repeated table header'
     for block in p.get_text('dict')['blocks']:
      if block['type']!=0:continue
      for line in block['lines']:
       for span in line['spans']:
        x0,y0,x1,y1=span['bbox']
        assert 25<=x0<x1<=p.rect.width-25,(count,index,span)
        assert 8<=y0<y1<=p.rect.height-8,(count,index,span)
     p.get_pixmap(matrix=fitz.Matrix(1.4,1.4),alpha=False).save(output/f'proposta-{count}-pagina-{index+1}.png')
    assert len(doc)<=(1 if count in [0,12] else 4),(count,len(doc))
    print(f'PASS PDF: {count} items, {len(doc)} pages, contacts/serials/totals intact, no private costs, no clipping, repeated headers and page numbering')
    doc.close();page.close()
  finally:browser.close()

if __name__=='__main__':main()
