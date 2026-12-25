"""Shadow-only evaluation of matched Q4 observations. Never sends a control."""
import hashlib
import json
import time
import zipfile
import torch
from pair70 import api, p, r, ev, digest
from trt_runtime import Runtime, PLAN
from commands import tensor_hash


def read(name, revision, prefix='crossing75-'):
    path = ev/f'{prefix}{name}.zip'
    inputs = []
    with zipfile.ZipFile(path) as z:
        data = json.loads(z.read('manifest.json'))
        info = data['info']
        assert not data['errors'] and info['build'] == f'TaniWorld 0.{revision}.0'
        assert info['cfg']['refeMode'] == 'feedback'
        assert info['driver'] == 'Manual keyboard'
        assert r.exact_profile(info['rig'], r.model) is not None
        for i, pose in enumerate(data['poses']):
            obs = pose['packet']
            assert obs['tick'] == pose['row']['tick'] == 8340 + 6*i
            assert obs['t_us'] == 139000000 + 100000*i
            assert obs['ego']['wheelbase_m'] == 2.764 and r.feedback(obs['ego'])
            assert not pose['row']['contacts'] and not pose['row']['guard']
            assert tuple(pose['views']) == r.ORDER
            images = {}
            for camera, view in pose['views'].items():
                b = z.read(view['path'])
                assert hashlib.sha256(b).hexdigest() == view['sha']
                images[camera] = b
            inputs.append(dict(images=images, ego=obs['ego'], navigation=obs['navigation'],
                               t_us=obs['t_us'], calibration=info['rig']))
    assert len(inputs) == 41
    return digest(path), data, inputs


def assess(packet, runtime):
    torch.cuda.synchronize()
    start = time.perf_counter()
    if runtime is None:
        x, kin, cmd, calibration = r.inputs(**packet)
        out = r.model(x, kin, cmd, calib=calibration)
        response = r.finish(*out, packet['ego']['vx'], packet['t_us'], start, 2.764, True)
    else:
        results = []
        response = runtime.predict('trt-graph', packet, results.append)
        assert len(results) == 1
        out = results[0]
    torch.cuda.synchronize()
    ms = 1000*(time.perf_counter()-start)
    assert all(t.dtype == torch.float32 and t.isfinite().all() for t in out)
    assert response['plan']['tracker'] == r.TRACKER
    return dict(ms=ms, **api['state'](response, tensor_hash(out)))


@torch.inference_mode()
def run():
    assert r.PROFILE == 'reference' and r.SCALE == 1 and r.DTYPE == torch.float32
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    old, source, a = read('old', 73)
    new, target, b = read('new', 74)
    for k in ('cfg', 'w', 'rig', 'quality'):
        assert source['info'][k] == target['info'][k]
    rows = []
    for u, v in zip(source['poses'], target['poses'], strict=True):
        assert u['row'] == v['row'] and u['packet'] == v['packet']
        different = [c for c in r.ORDER if u['views'][c]['sha'] != v['views'][c]['sha']]
        rows.append(dict(tick=v['row']['tick'], different=different, command=v['packet']['navigation']['command']))
    spec = dict(checkpoint=r.SHA, engine=PLAN, gpu=torch.cuda.get_device_name(), torch=str(torch.__version__),
                reference=old, comparison=new, tracker=r.TRACKER, rows=rows)
    for mode in ('native','graph'):
        runtime = None if mode == 'native' else Runtime()
        if runtime:
            runtime.prepare('trt-graph', b[0]['calibration'])
        for _ in range(2):
            assess(b[0], runtime)
        for i, row in enumerate(rows):
            batch = [('old', a[i]), ('new', b[i])]
            if i%2:
                batch.reverse()
            row[mode] = {label: assess(packet, runtime) for label, packet in batch}
            row[mode]['delta'] = p.compare(row[mode]['old'], row[mode]['new'])
            if i%10 == 0:
                row[mode]['repeat'] = assess(b[i], runtime)
                print(mode, i, round(row[mode]['new']['ms'], 1), flush=True)
            if runtime:
                row['precision'] = p.compare(row['native']['new'], row[mode]['new'])
        if runtime:
            runtime.pool.shutdown()
        print(mode, 'matching plan indices', sum(row[mode]['delta']['index_same'] for row in rows), flush=True)
        suffix = 'native' if mode=='native' else 'results'
        (ev/f'crossing75-{suffix}.json').write_text(json.dumps(spec, allow_nan=False))


if __name__ == '__main__':
    run()
