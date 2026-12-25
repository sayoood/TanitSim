"""Independently read the archived maps with Pillow and check every reported pixel count."""
import io, json, zipfile
from pathlib import Path
import numpy as np
from PIL import Image

base = Path(__file__).resolve().parents[1] / 'evidence'
info = json.loads((base / 'visibility.json').read_text('utf-8'))
table = {(t['camera'], t['tick']): t for t in info['tests']}
total, visible, pixels = 0, 0, 0
with zipfile.ZipFile(base / 'TaniWorld-visibility.zip') as archive:
    assert archive.testzip() is None
    data = json.loads(archive.read('manifest.json'))
    calibrated = {c['name']: c for c in data['rig']}
    for f in data['frames']:
        actors = f['cars'] + f['people'] + f['elevated'] + data['parked']
        ids = {int(a['id'])+1 for a in actors}
        assert len(ids) == len(actors)
        for name, pair in f.get('rasters', {}).items():
            stats, c = table[(name, f['tick'])], calibrated[name]
            depth, labels = [np.array(Image.open(io.BytesIO(archive.read(pair[k])))) for k in ('depth', 'instance')]
            assert depth.shape == labels.shape == (c['height'], c['width'])
            assert depth.dtype.itemsize >= 2 and labels.dtype.itemsize >= 2
            assert np.all(depth[labels > 0] > 0)
            present = set(np.unique(labels)) - {0}
            assert present <= ids and len(present) == stats['visible']
            cyclist = depth[labels == 1601]
            assert cyclist.size == stats['cyclist']
            if cyclist.size:
                assert np.min(cyclist) == stats['min'] and np.max(cyclist) == stats['max']
                visible += 1
            total += 1
            pixels += depth.size
assert total == len(table) == data['mapSamples']
print(total, 'pairs,', pixels, 'rays,', visible, 'images with cyclist pixels')
