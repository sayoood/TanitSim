"""Evaluate images only. No actuation, model changes, ground truth input or live server."""
import json,zipfile,runpy,copy,time,gc,sys
from pathlib import Path
api=runpy.run_path(str(Path(__file__).with_name('engine-test.py')))
import torch,numpy as np,precision as p
from commands import tensor_hash
from tracking import TRACKER
ev=api['root']/'evidence'
r=p.refe

def sample(net,packet):
    torch.cuda.synchronize()
    start=time.perf_counter()
    x,k,nav,cal=r.inputs(**packet)
    out=net(x,k,nav,calib=cal)
    response=r.finish(*out,packet['ego']['vx'],packet['t_us'],start,packet['ego']['wheelbase_m'],True)
    torch.cuda.synchronize()
    ms=1000*(time.perf_counter()-start)
    assert all(t.dtype==torch.float32 and torch.isfinite(t).all() for t in out)
    plan=response['plan']
    assert plan['tracker']==TRACKER and not torch.backends.cuda.matmul.allow_tf32
    return dict(index=plan['index'],value=plan['predicted_score'],path=plan['trajectory'],ddc=plan['ddc'],
        controls=[response[key] for key in ('steer','throttle','brake')],sha256=tensor_hash(out),ms=ms)

def compare(rows,a,b):
    pairs=[p.compare(row[a[0]][a[1]],row[b[0]][b[1]]) for row in rows if b[1] in row[b[0]]]
    assert all(v['valid'] for v in pairs)
    stats={'n':len(pairs)}
    for k in ('raw_same','index_same','controls_same','action_same','steer_same'):
        stats[k]=sum(v[k] for v in pairs)
    for k in ('mean_xy_m','max_xy_m','max_control','steer_delta','score_delta'):
        vals=[v[k] for v in pairs]
        stats[k]=dict(mean=float(np.mean(vals)),p95=float(np.percentile(vals,95)),maximum=max(vals))
    return stats

@torch.inference_mode()
def measure(variants,lamps=False):
    rev=68 if lamps else 67
    source=ev/f'surface-packets{rev}.zip'
    modes={'native':None,'mixed':'vision16-packed-l3',**{v:'vision67-'+v+'-l3' for v in variants}}
    with zipfile.ZipFile(source) as z:
        data=json.loads(z.read('manifest.json'))
        if lamps:assert data['info']['treatment']=='frontOptics' and data['info']['build']=='TaniWorld 0.68.0'
        rig=data['info']['rig']
        assert r.exact_profile(rig,r.model) is not None
        rows=[]
        for pose in data['poses']:
            views={}
            for name,paths in pose['views'].items():
                images={c:z.read(paths[c]) for c in r.ORDER}
                inputs=pose['packet']
                assert inputs['ego']['wheelbase_m']==2.764 and r.feedback(inputs['ego'])
                assert inputs['navigation']['command'] in r.COMMANDS[:3]
                views[name]=dict(images=images,ego=inputs['ego'],navigation=inputs['navigation'],t_us=inputs['t_us'],calibration=rig)
            if 'repeat' in views:assert views['repeat']==views['scan']
            changed=[c for c in r.ORDER if views['scan']['images'][c]!=views['revised']['images'][c]]
            rows.append(dict(tick=pose['tick'],brake=pose['brake'],distance=pose['distance'],speed=pose['packet']['ego']['vx'],changed=changed,views=views))
    assert len(rows)==24
    engines={}
    timing={}
    for mode,label in modes.items():
        if label:
            r.model.backbone=torch.nn.Identity()
            gc.collect()
            torch.cuda.empty_cache()
            engine=api['Trt'](label)
            engines[mode]=engine.info
            if mode=='mixed':assert engine.info['engine_sha256']=='1519de8d7d28ece31733392a94e27f364a0680d24296b41e52774e3aff7e33cd'
            else:assert engine.info['export']['scale_source']==api['digest'](ev/'scales67.json')
            net=copy.copy(r.model)
            net._modules=r.model._modules.copy()
            net.backbone=p.Vision(r.model.backbone,engine)
        else:net=r.model
        for _ in range(3):sample(net,rows[0]['views']['scan'])
        ms=[]
        for row in rows:
            row[mode]={key:sample(net,packet) for key,packet in row['views'].items()}
            ms.extend(row[mode][key]['ms'] for key in ('scan','revised'))
        timing[mode]=dict(n=len(ms),median=float(np.median(ms)),p95=float(np.percentile(ms,95)),within100=sum(t<=100 for t in ms))
        print(mode,timing[mode],flush=True)
        del net
        if label:del engine
    for row in rows:del row['views']
    results={}
    for mode in modes:
        results[mode]=dict(finish=compare(rows,(mode,'scan'),(mode,'revised')),repeat=compare(rows,(mode,'scan'),(mode,'repeat')),
            revised_vs_native=compare(rows,('native','revised'),(mode,'revised')))
        for what,stats in results[mode].items():
            print(mode,what,stats['n'],stats['raw_same'],stats['index_same'],stats['action_same'],stats['max_xy_m']['maximum'])
    report=dict(summary=results,timing_ms=timing,controller=TRACKER,fixture=api['digest'](source),torch=str(torch.__version__),
        model=r.SHA,device=torch.cuda.get_device_name(),engines=engines,rows=rows)
    (ev/f'surface-inference{rev}.json').write_text(json.dumps(report,allow_nan=False))
if __name__=='__main__':
    lamps=sys.argv[1:]==['--lamps']
    variants=[] if lamps else sys.argv[1:] or ['fp8']
    assert set(variants)<=set(['fp8','mlp8'])
    measure(variants,lamps)
