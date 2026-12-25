"""Isolate a real, small JPEG difference. Run the same paired observations offline."""
import hashlib
import io
from PIL import Image
import json
import zipfile
import time
import numpy as np
import torch
from crossing75 import Runtime, PLAN, ev, r, api
from commands import packet_at


def sha(b):
    return hashlib.sha256(b).hexdigest()


def pair():
    traces = {}
    packets = {}
    with zipfile.ZipFile(ev/'stone81-rainretry-1.zip') as z:
        m = json.loads(z.read('manifest.json'))
        pkt = packet_at(z, m, next(f for f in m['frames'] if f['tick'] == 6))
    assert tuple(pkt['images']) == r.ORDER and r.exact_profile(m['rig'], r.model) is not None
    for name in ('rainretry', 'rain'):
        row = json.loads((ev/('stone81-'+name+'-trace.jsonl')).read_text().splitlines()[1])
        assert pkt['t_us'] == row['t_us'] == 100000 and pkt['ego'] == row['ego']
        assert pkt['navigation']['command'] == row['navigation']['command']
        images = pkt['images'].copy()
        if name == 'rain':
            with zipfile.ZipFile(ev/'rig82-base.zip') as z:
                images['CAM_B0'] = z.read(row['jpeg'][3]+'.jpg')
        assert [sha(b) for b in images.values()] == row['jpeg']
        packets[name] = dict(pkt, images=images, navigation=row['navigation'])
        traces[name] = row
    a,b = traces.values()
    assert a['navigation'] == b['navigation'] and a['jpeg'][3] != b['jpeg'][3]
    for name in ('rainc','raind'):
        with zipfile.ZipFile(ev/('stone82-'+name+'-1.zip')) as z:
            m = json.loads(z.read('manifest.json'))
            pkt = packet_at(z, m, next(f for f in m['frames'] if f['tick'] == 102))
        row = json.loads((ev/('stone82-'+name+'-trace.jsonl')).read_text().splitlines()[17])
        assert pkt['t_us'] == row['t_us'] == 1700000 and pkt['ego'] == row['ego']
        assert pkt['navigation']['command'] == row['navigation']['command']
        assert r.exact_profile(m['rig'], r.model) is not None
        assert [sha(b) for b in pkt['images'].values()] == row['jpeg']
        packets[name] = dict(pkt, navigation=row['navigation'])
        traces[name] = row
    a,b = traces['rainc'],traces['raind']
    assert a['navigation'] == b['navigation'] and a['ego'] == b['ego']
    assert [i for i in range(4) if a['jpeg'][i]!=b['jpeg'][i]] == [1]
    return packets, traces


def measure(packet, rt):
    torch.cuda.synchronize()
    start = time.perf_counter()
    if rt:
        collect = []
        response = rt.predict('trt-graph', packet, collect.append)
        out, = collect
    else:
        x, kin, cmd, calibration = r.inputs(**packet)
        out = r.model(x, kin, cmd, calib=calibration)
        response = r.finish(*out, packet['ego']['vx'], packet['t_us'], start, 2.764, True)
    torch.cuda.synchronize()
    ms = 1000*(time.perf_counter()-start)
    assert response['plan']['tracker'] == r.TRACKER
    assert all(t.dtype == torch.float32 and t.isfinite().all() for t in out)
    path, logits = [v[0].detach().cpu().numpy() for v in out]
    values = np.column_stack((path.reshape(64,60),logits)).astype('<f4')
    assert values.shape == (64,66)
    return dict(ms=ms, **api['state'](response, sha(values.tobytes()))), values


def pixels(left, right, key):
    a,b = [np.asarray(Image.open(io.BytesIO(pkt['images'][key])).convert('RGB')).astype('int16')
           for pkt in (left,right)]
    d = np.abs(a-b)
    y,x = np.where(d.max(axis=2)>0)
    return dict(pixels=len(x),maxDelta=int(d.max()),meanDelta=float(d.mean()),
                bounds=list(map(int,(x.min(),y.min(),x.max(),y.max()))) if len(x) else [])


def delta(x, y):
    (a,u), (b,v) = x,y
    points = np.linalg.norm(np.array(a['path'])[:,:2]-np.array(b['path'])[:,:2], axis=1)
    return dict(winners=[a['index'], b['index']], max_xy_m=float(points.max()), mean_xy_m=float(points.mean()),
                final_xy_m=float(points[-1]), controls_abs=np.abs(np.subtract(a['controls'],b['controls'])).tolist(),
                changed_floats=int(np.sum(u!=v)),max_candidate_delta=float(np.abs(u[:,:60]-v[:,:60]).max()),
                max_logit_delta=float(np.abs(u[:,60:]-v[:,60:]).max()))


@torch.inference_mode()
def run():
    assert r.PROFILE == 'reference' and r.SCALE == 1 and r.DTYPE == torch.float32
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    packets,traces = pair()
    results, changes = {}, {}
    for mode in ('native','graph'):
        runtime = None if mode=='native' else Runtime()
        if runtime:
            runtime.prepare('trt-graph', packets['rainretry']['calibration'])
        for _ in range(2):
            measure(packets['rainretry'],runtime)
        batch = {key:measure(pkt,runtime) for key,pkt in packets.items()}
        for name in reversed(packets):
            again,_ = measure(packets[name],runtime)
            ref = batch[name][0]
            ref['repeat_exact'] = again['sha256']==ref['sha256']
            if runtime:
                ref['matches_live'] = traces[name]['sha']==ref['sha256'] and traces[name]['winner']==ref['index']
        changes[mode] = dict(rear=delta(batch['rainretry'], batch['rain']),
                             left=delta(batch['rainc'], batch['raind']))
        results[mode] = batch
        if runtime:
            runtime.pool.shutdown()
    comparison = {key:delta(results['native'][key],results['graph'][key]) for key in packets}
    data = dict(checkpoint=r.SHA, engine=PLAN, gpu=torch.cuda.get_device_name(), torch=str(torch.__version__),
                differences=dict(rear=pixels(packets['rainretry'],packets['rain'],'CAM_B0'),
                                 left=pixels(packets['rainc'],packets['raind'],'CAM_L0')),
                traces=traces, tracker=r.TRACKER, camera_effect=changes, precision=comparison,
                outputs={k:{i:v[0] for i,v in row.items()} for k,row in results.items()})
    print(changes,comparison)
    (ev/'sensitivity82.json').write_text(json.dumps(data,allow_nan=False))
    assert all(v[0]['matches_live'] for v in results['graph'].values())


if __name__ == '__main__':
    run()
