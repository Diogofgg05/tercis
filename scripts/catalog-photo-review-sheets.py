"""Create local contact sheets for manual verification; never alter catalog assets."""
import json
import pathlib
import pymupdf

root = pathlib.Path(__file__).resolve().parents[1]
folder = root / '.tools.local/photo-search'
rows = [r for r in json.loads((folder / 'downloads.json').read_text(encoding='utf-8')) if r['status'] == 'pending_visual_review']
for start in range(0, len(rows), 12):
    doc = pymupdf.open()
    page = doc.new_page(width=1440, height=1840)
    for pos, row in enumerate(rows[start:start + 12]):
        x, y = (pos % 3) * 480, (pos // 3) * 460
        page.insert_text((x + 10, y + 18), f"{start + pos}: {row['model']} / {row['reference']}", fontsize=12)
        page.insert_image(pymupdf.Rect(x + 5, y + 30, x + 475, y + 455), filename=str(root / row['local_path']), keep_proportion=True)
    page.get_pixmap().save(str(folder / f'review-{start // 12:03}.png'))
    doc.close()
(folder / 'review-index.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding='utf-8')
print(f'{len(rows)} candidates / {(len(rows) + 11) // 12} sheets')
