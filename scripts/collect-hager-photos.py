"""Collect exact-reference Hager images for visual review; never publishes assets."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import re
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / '.tools.local/photo-search'


def read(path):
    return json.loads((ROOT / path).read_text(encoding='utf-8'))


def webp_size(data):
    if data[:4] != b'RIFF' or data[8:12] != b'WEBP':
        raise ValueError('Expected original WebP image')
    offset = 12
    while offset + 8 <= len(data):
        kind = data[offset:offset + 4]
        size = int.from_bytes(data[offset + 4:offset + 8], 'little')
        chunk = data[offset + 8:offset + 8 + size]
        if len(chunk) != size:
            raise ValueError('Truncated WebP image')
        if kind == b'VP8X' and size >= 10:
            return 1 + int.from_bytes(chunk[4:7], 'little'), 1 + int.from_bytes(chunk[7:10], 'little')
        if kind == b'VP8 ' and size >= 10 and chunk[3:6] == b'\x9d\x01\x2a':
            return int.from_bytes(chunk[6:8], 'little') & 0x3fff, int.from_bytes(chunk[8:10], 'little') & 0x3fff
        if kind == b'VP8L' and size >= 5 and chunk[0] == 0x2f:
            bits = int.from_bytes(chunk[1:5], 'little')
            return (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1
        offset += 8 + size + size % 2
    raise ValueError('WebP dimensions unavailable')


def collect(row):
    reference = row['reference']
    amps = int(reference[-2:])
    url = f'https://hager.com/de/katalog/produkt/{reference.lower()}-ls-schalter-1-polig-6ka-b-{amps}a-1m'
    record = dict(reference=reference, model=reference, brand='Hager', product_url=url)
    try:
        with urllib.request.urlopen(url, timeout=25) as response:
            html = response.read(4_000_001).decode('utf-8')
        pattern = rf'https://assets\.hager\.com/step-content/P/HA_\d+/11/std\.lang\.all/{re.escape(reference)}\.webp'
        matches = re.findall(pattern, html)
        if not matches:
            raise ValueError('No exact-reference official image found')
        source = matches[0]
        with urllib.request.urlopen(source, timeout=25) as response:
            data = response.read(12_000_001)
        if len(data) > 12_000_000:
            raise ValueError('Image is too large')
        width, height = webp_size(data)
        if min(width, height) < 300:
            raise ValueError('Insufficient native resolution')
        digest = hashlib.sha256(data).hexdigest()
        path = FOLDER / (digest + '.webp')
        path.write_bytes(data)
        record.update(source_url=source, download_url=source, local_path=path.relative_to(ROOT).as_posix(),
                      width=width, height=height, sha256=digest, bytes=len(data), status='pending_visual_review')
    except (OSError, ValueError, RuntimeError) as error:
        record.update(status='download_failed', error=str(error))
    return record


if __name__ == '__main__':
    rows = read('data/reference-details.json') + read('data/additional-components.json')
    rows = [row for row in rows if row['brand'] == 'Hager' and not row['image_url'] and re.fullmatch('MBN1[0-9]{2}', row['reference'])]
    FOLDER.mkdir(parents=True, exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(collect, rows))
    downloads = read('.tools.local/photo-search/downloads.json')
    existing = {(r['reference'], r.get('sha256')) for r in downloads}
    downloads.extend(row for row in results if (row['reference'], row.get('sha256')) not in existing)
    (FOLDER / 'downloads.json').write_text(json.dumps(downloads, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps([{'reference': r['reference'], 'status': r['status'], 'error': r.get('error')} for r in results]))
