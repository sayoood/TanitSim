"""Isolate the camera change from precision changes at the same measured poses."""
import hashlib
import json
import statistics
import zipfile

import torch
from crossing75 import Runtime, PLAN, ev, r, assess, p, digest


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


@torch.inference_mode()
def run():
    assert r.PROFILE == 'reference' and r.SCALE == 1 and r.DTYPE == torch.float32
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    sources, packets, rows = inputs()
    print('Pairs',len(rows),flush=True)
    for mode in ('native','graph'):
        runtime = None if mode=='native' else Runtime()
        if runtime:
            runtime.prepare('trt-graph', packets[0]['off']['calibration'])
        try:
            for _ in range(3):
                assess(packets[0]['off'], runtime)
            for i, (row, pkt) in enumerate(zip(rows,packets,strict=True)):
                row[mode] = pair = {}
                for key in (('on','off') if i%2 else ('off','on')):
                    pair[key] = assess(pkt[key], runtime)
                row[mode+'_effect'] = p.compare(pair['off'], pair['on'])
                if runtime:
                    row['precision'] = {k:p.compare(row['native'][k],pair[k]) for k in ('off','on')}
                if i%10==0:
                    print(mode,i,round(pair['on']['ms'],2),flush=True)
        finally:
            if runtime:
                runtime.pool.shutdown()
        print(mode, statistics.median(row[mode][k]['ms'] for row in rows for k in ('off','on')),
              'ms', flush=True)
    d = dict(checkpoint=r.SHA, engine=PLAN, gpu=torch.cuda.get_device_name(), torch=str(torch.__version__),
             sources=sources, tracker=r.TRACKER, rows=rows)
    (ev/'rear86-inference.json').write_text(json.dumps(d, allow_nan=False))


if __name__ == '__main__':
    run()
