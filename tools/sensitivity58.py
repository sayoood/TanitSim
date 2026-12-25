"""Isolate the first changed camera set. Each query recomputes all four views.
The two original packets must match except for JPEG bytes. No simulator state
or training weights are changed. This measures a single observation.
"""
import hashlib
import itertools
import json
import os
import zipfile

import numpy as np

os.environ['TANI_REFE_MODE'] = 'reference'
from trt_runtime import Runtime, PLAN, refe
from commands import packet_at


def sample(record, tick):
    for file in record['files']:
        path = (refe.ROOT / file['path']).resolve()
        assert path.parent == (refe.ROOT / 'evidence').resolve()
        with path.open('rb') as f:
            assert hashlib.file_digest(f, 'sha256').hexdigest() == file['sha256']
        with zipfile.ZipFile(path) as z:
            meta = json.loads(z.read('manifest.json'))
            f = next((f for f in meta['frames'] if f['tick'] == tick), None)
            if f is None:
                continue
            assert f.get('result'), 'First difference has no policy reply'
            assert f['result']['plan']['engine_sha256'] == PLAN
            assert f['result']['plan']['checkpoint'] == refe.SHA
            return packet_at(z, meta, f), compact(f['result'])
    raise ValueError('Missing paired observation')


def compact(output):
    plan = output['plan']
    controls = [output[k] for k in ('steer', 'throttle', 'brake')]
    return dict(index=plan['index'], score=plan['predicted_score'], ddc=plan['ddc'],
                controls=controls, trajectory=plan['trajectory'])


def delta(x, y):
    p, q = (np.array(r['trajectory']) for r in (x, y))
    return dict(same_index=x['index'] == y['index'],
                control_delta=(np.array(y['controls']) - x['controls']).tolist(),
                max_xy_m=float(np.linalg.norm((q - p)[:, :2], axis=1).max()))


def run():
    data = json.loads((refe.ROOT / 'evidence/repeat58.json').read_text())
    metrics = data['comparison']['metrics']
    tick = metrics['images']['first']
    if tick is None:
        raise ValueError('The recordings have no differing camera sets to isolate')
    assert metrics['state']['first'] is None or metrics['state']['first'] > tick
    (p, log_a), (q, log_b) = [sample(r, tick) for r in data['logs']]
    a, b = p.pop('images'), q.pop('images')
    assert p == q
    varied = [k for k in a if a[k] != b[k]]
    pixels = {}
    for key in a:
        d = np.abs(refe.decode_jpeg(a[key]).astype(np.int16) - refe.decode_jpeg(b[key]))
        pixels[key] = dict(changed_pixels=int(np.any(d, axis=2).sum()), total=d.shape[0]*d.shape[1],
                           max_channel=int(d.max()), mean_absolute=float(d.mean()))
    runtime = Runtime()
    runtime.prepare('trt-graph', p['calibration'])
    rows = []
    for n in range(len(varied) + 1):
        for changed in itertools.combinations(varied, n):
            packet = dict(p, images={k:b[k] if k in changed else a[k] for k in a})
            mixed = compact(runtime.predict('trt-graph', packet))
            native = compact(refe.predict(**packet))
            rows.append(dict(from_b=list(changed), mixed=mixed, native=native, precision=delta(native, mixed),
                             mixed_delta=delta(log_a, mixed), native_delta=delta(rows[0]['native'], native) if rows else delta(native, native)))
    # Repeat in reverse order to detect state leaking across requests.
    for row in reversed(rows):
        packet = dict(p, images={k:b[k] if k in row['from_b'] else a[k] for k in a})
        row['mixed_repeat'] = compact(runtime.predict('trt-graph', packet)) == row['mixed']
        row['native_repeat'] = compact(refe.predict(**packet)) == row['native']
    matches = [rows[0]['mixed'] == log_a, rows[-1]['mixed'] == log_b]
    print('tick', tick, 'matches recorded', matches, 'decoded pixels', pixels)
    for row in rows:
        print(row['from_b'], row['mixed_delta'], row['native_delta']['max_xy_m'],row['mixed_repeat'],row['native_repeat'])
    if not all(matches) or not all(r['mixed_repeat'] and r['native_repeat'] for r in rows):
        raise RuntimeError('Endpoint or reverse repeat check failed. No validated report written.')
    report = dict(tick=tick, engine=PLAN, checkpoint=refe.SHA, ego=p['ego'], navigation=p['navigation'], pixels=pixels,
                  endpoints_match=matches, rows=rows)
    (refe.ROOT / 'evidence/sensitivity58.json').write_text(json.dumps(report, indent=2, allow_nan=False))


if __name__ == '__main__':
    run()
