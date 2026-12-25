"""Paired open-loop replay. Separate restart variability, intended changes and precision."""
import hashlib
import json
from zipfile import ZipFile

import numpy as np
import torch

from crossing75 import Runtime, PLAN, ev, r, assess, p, digest


def inputs():
    source = ev / 'orchard107-installed.zip'
    stage = ev / 'packets107-stage.zip'
    ordered = ev / 'packets107-ordered.zip'
    sources = {f.name: digest(f) for f in (source, stage, ordered)}
    pairs = []

    def add(kind, a, b, imgs):
        assert all(a[k] == b[k] for k in ('hour', 'tick', 'ego', 'navigation'))
        assert r.feedback(a['ego']) and a['ego']['wheelbase_m'] == 2.764
        assert a['navigation']['one_hot'] == [int(k == a['navigation']['command']) for k in r.COMMANDS]
        common = dict(ego=a['ego'], navigation=a['navigation'], t_us=round(a['tick']*1e6/60), calibration=rig)
        changed = [cam for cam in r.ORDER if imgs[0][cam] != imgs[1][cam]]
        pairs.append((dict(kind=kind, tick=a['tick'], hour=a['hour'], command=a['navigation']['command'],
                           changed=changed), [dict(images=image, **common) for image in imgs]))

    with ZipFile(source) as z:
        data = json.loads(z.read('manifest.json'))
        assert data['build'] == 'TaniWorld 0.107.0' and not data['errors']
        rig = data['rig']
        assert tuple(c['name'] for c in rig) == r.ORDER
        assert r.exact_profile(rig, r.model) is not None
        for a,b in zip(data['rows'][::2], data['rows'][1::2], strict=True):
            assert not a['current'] and b['current'] and a['position'] == b['position']
            imgs = []
            for row in (a,b):
                images = {k:z.read(row['files'][k]['path']) for k in r.ORDER}
                assert all(hashlib.sha256(buf).hexdigest()==row['files'][k]['sha'] for k,buf in images.items())
                imgs.append(images)
            add('scene', a, b, imgs)
    assert len(pairs) == 13
    with ZipFile(stage) as za, ZipFile(ordered) as zb:
        before, after = [json.loads(z.read('manifest.json')) for z in (za,zb)]
        assert not before['errors'] and not after['errors']
        for period in ('day','night'):
            f = ev / ('drive106-stage-'+period+'-new-branch-continuous.json')
            sources[f.name] = digest(f)
            run = json.loads(f.read_bytes())
            for row in run['rows'][:12]:
                base = dict(row, hour=run['hour'])
                def match(d):
                    return [v['hashes'] for v in d['samples'] if v['tick']==row['tick'] and v['hour']==run['hour']]
                earlier, later = match(before),match(after)
                assert len(earlier)==len(later)==8 and all(h==later[0] for h in later)
                diff = [h for h in earlier if h!=later[0]]
                if not diff:
                    continue
                assert all(h==diff[0] for h in diff)
                imgs = []
                for z, keys in [(za,diff[0]),(zb,later[0])]:
                    images = {k:z.read(keys[k]+'.jpg') for k in r.ORDER}
                    assert all(hashlib.sha256(buf).hexdigest()==keys[k] for k,buf in images.items())
                    imgs.append(images)
                add('restart',base,base,imgs)
    assert len(pairs)==24
    return sources, pairs


def summary(changes):
    assert all(c['valid'] for c in changes)
    matches = {k:sum(c[k] for c in changes) for k in ['raw_same','index_same','controls_same','action_same']}
    return dict(pairs=len(changes), **matches, max_control=max(c['max_control'] for c in changes),
                max_xy_m=max(c['max_xy_m'] for c in changes))


@torch.inference_mode()
def run():
    assert r.PROFILE=='reference' and r.SCALE==1 and r.DTYPE==torch.float32 and not r.shared_pool
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    sources,pairs=inputs()
    stats = {}
    print('Pairs',len(pairs), flush=True)
    for mode in ('native','graph'):
        runtime = None if mode=='native' else Runtime()
        if runtime:
            runtime.prepare('trt-graph',pairs[0][1][0]['calibration'])
        try:
            for _ in range(3):
                assess(pairs[0][1][0],runtime)
            for i,(row,pair) in enumerate(pairs):
                result = row[mode] = {}
                for index in ((1,0) if i%2 else (0,1)):
                    result[['before','after'][index]]=assess(pair[index],runtime)
                row[mode+'_delta']=p.compare(result['before'],result['after'])
                if runtime:
                    row['precision']=p.compare(row['native']['after'],result['after'])
            times=np.array([row[mode][key]['ms'] for row,_ in pairs for key in ('before','after')])
            stats[mode]=dict(n=len(times),median_ms=float(np.median(times)),p95_ms=float(np.percentile(times,95)),
                             under100=int(np.sum(times<100)))
            print(mode,stats[mode],flush=True)
        finally:
            if runtime:
                runtime.pool.shutdown()
    for kind in ('scene','restart'):
        rows = [row for row,_ in pairs if row['kind']==kind]
        stats[kind]={k:summary([r0[k] for r0 in rows]) for k in ('native_delta','graph_delta','precision')}
        print(kind,stats[kind],flush=True)
    data=dict(checkpoint=r.SHA, engine=PLAN, gpu=torch.cuda.get_device_name(), torch=str(torch.__version__),
              sources=sources, tracker=r.TRACKER, stats=stats, rows=[row for row,_ in pairs])
    (ev/'infer107.json').write_text(json.dumps(data,allow_nan=False,indent=2)+'\n',encoding='utf-8')


if __name__ == '__main__':
    run()
