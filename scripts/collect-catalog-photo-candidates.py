"""Download search candidates to ignored local storage; never publish unreviewed photos.

Input: data/catalog-photo-candidates.json (exact product-page provenance).
Output: .tools.local/photo-search/downloads.json and original image bytes.
Requires PyMuPDF for decoding/dimension checks; no image editing or upscaling.
"""
import concurrent.futures
import hashlib
import json
import pathlib
import urllib.request

import pymupdf

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUTPUT = ROOT / '.tools.local/photo-search'
OUTPUT.mkdir(parents=True, exist_ok=True)
cache_file = OUTPUT / 'downloads.json'
cache = {r['source_url']: r for r in json.loads(cache_file.read_text(encoding='utf-8'))} if cache_file.exists() else {}


def download(candidate):
    result = dict(candidate)
    cached = cache.get(candidate['source_url'])
    if cached and cached.get('sha256'):
        path = ROOT / cached['local_path']
        if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == cached['sha256']:
            return dict(cached, **candidate)
    # ABB publishes both thumbnail and larger variants at the same asset identifier.
    urls = [candidate['source_url'].replace('_400x400.', '_720x540.'), candidate['source_url']]
    for url in dict.fromkeys(urls):
        try:
            request = urllib.request.Request(url, headers={'User-Agent': 'TERCIS-catalog-review/1.0'})
            with urllib.request.urlopen(request, timeout=20) as response:
                data = response.read(12_000_001)
                mime = response.headers.get_content_type()
            if len(data) > 12_000_000 or not mime.startswith('image/'):
                raise ValueError('Not an image or oversized response')
            image = pymupdf.Pixmap(data)
            if min(image.width, image.height) < 300:
                raise ValueError('Image resolution below 300 pixels')
            digest = hashlib.sha256(data).hexdigest()
            suffix = '.png' if mime == 'image/png' else '.jpg' if mime == 'image/jpeg' else '.gif'
            path = OUTPUT / (digest + suffix)
            path.write_bytes(data)
            result.update(download_url=url, local_path=str(path.relative_to(ROOT)), sha256=digest,
                          width=image.width, height=image.height, bytes=len(data), status='pending_visual_review')
            result.pop('error', None)
            return result
        except (OSError, ValueError, RuntimeError) as error:
            result.update(status='download_failed', error=str(error))
    return result


if __name__ == '__main__':
    candidates = json.loads((ROOT / 'data/catalog-photo-candidates.json').read_text(encoding='utf-8'))
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(download, candidates))
    (OUTPUT / 'downloads.json').write_text(json.dumps(results, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'candidates': len(results), 'downloaded': sum(r['status'] == 'pending_visual_review' for r in results),
                      'unique_images': len({r.get('sha256') for r in results if r.get('sha256')})}))
