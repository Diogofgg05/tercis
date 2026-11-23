"""Import only explicitly reviewed, checksum-bound photographs into the local catalog.

Does not connect to a database. References, specifications, costs and custom images
are preserved. Pending/rejected candidates cannot enter the published manifest.
"""
import hashlib
import json
import pathlib
import re
import shutil
from datetime import date

ROOT = pathlib.Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_text(encoding='utf-8'))


def write(path, value):
    (ROOT / path).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def main():
    downloads = read('.tools.local/photo-search/downloads.json')
    decisions = {(r['reference'], r['sha256']): r for r in read('data/catalog-photo-review.json')}
    manifest = read('data/abb-product-photos.json') + read('data/vendor-product-photos.json')
    known = {r['reference'] for r in manifest}
    target = ROOT / 'public/catalog/verified'
    target.mkdir(exist_ok=True)
    imported = []
    # Validate all decisions and bytes before changing any catalog JSON.
    for row in downloads:
        decision = decisions.get((row['reference'], row.get('sha256')))
        if not decision or decision['status'] != 'approved' or row['reference'] in known:
            continue
        if row['status'] != 'pending_visual_review' or not decision.get('reason'):
            raise ValueError('Missing download or review evidence: ' + row['reference'])
        source = (ROOT / row['local_path']).resolve()
        if not source.is_relative_to((ROOT / '.tools.local/photo-search').resolve()):
            raise ValueError('Candidate path outside review folder')
        data = source.read_bytes()
        if hashlib.sha256(data).hexdigest() != row['sha256']:
            raise ValueError('Reviewed photograph bytes changed: ' + row['reference'])
        if not re.fullmatch(r'[A-Za-z0-9-]+', row['reference']):
            raise ValueError('Invalid asset reference')
        name = row['reference'].lower() + source.suffix
        photo = dict(path='/catalog/verified/' + name, manufacturer=row['brand'], reference=row['reference'],
                     model=row['model'], verified_marking=row['model'].split('-')[-1],
                     poles=int(re.search(r'S20([1-4])', row['model'])[1]) if row['brand']=='ABB' else 0, width=row['width'], height=row['height'],
                     source_url=row['download_url'], product_url=row['product_url'], sha256=row['sha256'],
                     bytes=row['bytes'], checked_on=decision.get('checked_on', date.today().isoformat()), review=decision['reason'])
        imported.append((source, target / name, photo))
    for source, destination, photo in imported:
        shutil.copyfile(source, destination)
        manifest.append(photo)
    records = []
    for filename in ['reference-details.json', 'additional-components.json', 'abb-expanded-components.json']:
        rows = read('data/' + filename)
        for row in rows:
            photo = next((p for p in manifest if p['reference'] == row['reference'] and p['manufacturer'] == row['brand']), None)
            if photo:
                if photo['manufacturer']=='ABB' and row['code'] != 'ABB-' + photo['model']:
                    raise ValueError('Code/reference disagreement: ' + row['code'])
                # Editorial files only; never overwrite a company upload.
                if not row['image_url'] or row['image_url'] == photo['path']:
                    row.update(image_url=photo['path'], image_caption=f"Fotografia verificada: {photo['manufacturer']} {photo['model']} · {photo['reference']}.")
        write('data/' + filename, rows)
        records.extend(rows)
    write('data/abb-product-photos.json', [p for p in manifest if p['manufacturer']=='ABB'])
    write('data/vendor-product-photos.json', [p for p in manifest if p['manufacturer']!='ABB'])
    write('data/product-photo-display.json', [{k:p[k] for k in ['path','manufacturer','reference','model','width','height']} for p in manifest])
    images = read('data/catalog-images.json')
    for _, _, photo in imported:
        images.append(dict(path=photo['path'], codes=[r['code'] for r in records if r['image_url'] == photo['path']],
                           reference=photo['reference'], caption='Fotografia verificada ' + photo['model'],
                           source_url=photo['source_url'], product_url=photo['product_url'],
                           manufacturer=photo['manufacturer'], checked_on=photo['checked_on']))
    write('data/catalog-images.json', images)
    print(json.dumps({'imported': len(imported), 'verified_total': len(manifest)}))


if __name__ == '__main__':
    main()
