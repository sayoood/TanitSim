"""Isolate the camera change from precision changes at the same measured poses."""
import hashlib
import json
from pathlib import Path
import zipfile

import refe as r
ev = Path(__file__).resolve().parents[1] / 'evidence'


def digest(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()


def inputs():
    source = ev / 'rear86-drive.json'
    jpgs = ev / 'rear86-drive.zip'
    meta = json.loads(source.read_text())
    assert meta['build'] == 'TaniWorld 0.86.0' and not meta['errors']
    rig = meta['rig']
    assert len(meta['samples']) == 201
    assert tuple(c['name'] for c in rig) == r.ORDER
    assert r.exact_profile(rig, r.model) is not None
    packets, rows = [], []
    with zipfile.ZipFile(jpgs) as z:
        for i, f in enumerate(meta['samples']):
            if not f['on']['maps']:
                continue
            assert f['t_us'] == 8000000 + i*100000 and f['tick'] == 480 + i*6
            assert r.feedback(f['ego']) and f['ego']['wheelbase_m'] == 2.764
            assert f['on']['maps'] == f['off']['maps']
            pair = {}
            for key in ('off','on'):
                images = {c: z.read(f'{i}-{key}-{c}.jpg') for c in r.ORDER}
                assert [hashlib.sha256(b).hexdigest() for b in images.values()] == f[key]['sha']
                pair[key] = dict(t_us=f['t_us'], ego=f['ego'], navigation=f['navigation'],
                                 calibration=rig, images=images)
            packets.append(pair)
            rows.append(dict(i=i, tick=f['tick'], changed=[c for c in r.ORDER if
                pair['off']['images'][c] != pair['on']['images'][c]]))
    assert len(rows) == 21
    return {f.name: digest(f) for f in (source,jpgs)}, packets, rows
