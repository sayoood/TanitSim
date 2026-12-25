"""Paired shadow replay on every dispatched command from the captured route."""
import os, hashlib, json, zipfile, time, sys
from pathlib import Path
os.environ['TANI_REFE_MODE']='reference'
import numpy as np
import torch
from trt_runtime import Runtime, PLAN, refe
from commands import packet_at, tensor_hash, valid_rig
from precision import compare

def extract(out, enhanced=False):
    traj, score = out
    p=score.float().sigmoid()[0]
    v=refe.rank(p,enhanced)
    order=torch.argsort(v,descending=True,stable=True)
    i,j=map(int,order[:2])
    return dict(sha256=tensor_hash(out),margin=float(v[i]-v[j]),second=j)

def evidence(x):
    p=x['plan']
    return dict(index=p['index'],value=p['predicted_score'],path=p['trajectory'],
                controls=[x[k] for k in ('steer','throttle','brake')])

@torch.inference_mode()
def run():
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    assert refe.PROFILE=='reference' and refe.SCALE==1
    e=Runtime()
    folder=refe.ROOT/'evidence'
    case=sys.argv[1] if len(sys.argv)>1 else 'crossing'
    if case.startswith('paired-'):
        name=case.removeprefix('paired-')
        assert name in ('turn','signal','unmarked','bends','circle','follow')
        logged=json.loads((folder/('case-'+name+'.json')).read_text())['refe']
        base=Path(logged['files'][0]['path']).name.removesuffix('-1.zip')
        source=json.loads((folder/(base+'.json')).read_text())
        assert source['egoModel']=='a6' and source['syncTicks']==6 and source['engine']=='trt-graph'
        stride,part_count,predictions,dest=6,source['parts'],source['predictions'],'route-audit-52-'+name+'.json'
        assert predictions==logged['result']['count']
    elif case=='review':
        base='REFe-nav-2-11-trt-review-fast-ticks24'
        stride,part_count,predictions,dest=24,3,74,'route-audit-37-review.json'
    elif case=='winter45':
        base='REFe-nav-winter-serial45-0-7-trt-graph-fast-ticks24'
        source=json.loads((folder/(base+'.json')).read_text())
        assert source['winterNight'] and source['syncTicks']==24 and source['engine']=='trt-graph'
        stride,part_count,predictions,dest=24,source['parts'],source['predictions'],'route-audit-45-winter.json'
    elif case=='q4':
        base='REFe-nav-q4-pane-side-boulevard-serial53-0-7-trt-graph-fast-ticks6'
        source=json.loads((folder/(base+'.json')).read_text())
        assert source['egoModel']=='q4' and source['syncTicks']==6 and source['engine']=='trt-graph'
        stride,part_count,predictions,dest=6,source['parts'],source['predictions'],'route-audit-53-q4.json'
    elif case=='sportback':
        base='REFe-nav-sportback-pane-side-boulevard-serial50-0-7-trt-graph-fast-ticks6'
        source=json.loads((folder/(base+'.json')).read_text())
        assert source['egoModel']=='a6' and source['syncTicks']==6 and source['engine']=='trt-graph'
        stride,part_count,predictions,dest=6,source['parts'],source['predictions'],'route-audit-50-sportback.json'
    elif case=='crossing':
        base='REFe-nav-0-7-trt-graph-fast'
        stride,part_count,predictions,dest=6,3,246,'route-audit-31.json'
    elif case in ('orchard','museum'):
        base={'orchard':'REFe-nav-2-11-trt-graph-fast-ticks24-route36',
              'museum':'REFe-nav-9-8-trt-graph-fast-ticks6'}[case]
        source=json.loads((folder/(base+'.json')).read_text())
        stride,part_count,predictions=source['syncTicks'],source['parts'],source['predictions']
        dest='route-audit-36-'+case+'.json'
        assert (stride,part_count,predictions)=={'orchard':(24,4,76),'museum':(6,2,154)}[case]
    else: raise ValueError('Unknown drive')
    rows=[]
    parts={}
    t=time.monotonic()
    for part in range(1,part_count+1):
        path=folder/f'{base}-{part}.zip'
        with path.open('rb') as stream:
            parts[path.name]=hashlib.file_digest(stream,'sha256').hexdigest()
        if case.startswith('paired-'):
            assert parts[path.name]==logged['files'][part-1]['sha256']
        with zipfile.ZipFile(path) as z:
            meta=json.loads(z.read('manifest.json'))
            assert meta['part']==part and meta['engine']==('trt-review' if case=='review' else 'trt-graph') and valid_rig(meta['rig'])
            for f in meta['frames']:
                r=f.get('result')
                if not r:continue
                if case=='winter45':
                    assert f['weather']['snow']==.73 and f['weather']['hour']==22.3
                assert r['tick']==f['tick']==stride*len(rows) and r['plan'].get('review',r['plan'])['engine_sha256']==PLAN
                packet=packet_at(z,meta,f)
                if case=='q4':
                    assert packet['ego']['wheelbase_m']==r['plan']['wheelbase_m']==2.764
                if case=='sportback' or case.startswith('paired-'):
                    assert packet['ego']['wheelbase_m']==r['plan']['wheelbase_m']==2.95
                current={}
                candidate=e.predict('trt-graph',packet,lambda output:current.update(extract(output,refe.feedback(packet["ego"]))))
                review=r['plan'].get('review')
                if review is None or not review['triggered']:
                    assert evidence(candidate)==evidence(r),f['tick']
                if case=='review':
                    assert review['mixed_index']==candidate['plan']['index']
                    assert review['margin']==current['margin']
                current.update(evidence(candidate))
                x,k,nav,calib=refe.inputs(**packet)
                out=refe.model(x,k,nav,calib=calib)
                ref=extract(out,refe.feedback(packet["ego"]))
                ref.update(evidence(refe.finish(*out,packet['ego']['vx'],f['t_us'],t,packet['ego'].get('wheelbase_m',2.8),refe.feedback(packet['ego']))))
                if review and review['triggered']:
                    assert evidence(r)=={k:ref[k] for k in evidence(r)},f['tick']
                delta=compare(ref,current)
                rows.append(dict(tick=f['tick'],command=f['nav']['command'],fp32=ref,fp16=current,delta=delta))
                if review:
                    rows[-1].update(review=review,selected=ref['index'] if review['triggered'] else current['index'])
                if len(rows)%20==0:print('checked',len(rows),'elapsed',round(time.monotonic()-t,1),flush=True)
    assert len(rows)==predictions
    stats={k:sum(r['delta'][k] for r in rows) for k in ('index_same','controls_same','raw_same','steer_same','action_same','threshold_same')}
    for k in ('max_control','max_xy_m','steer_delta','score_delta'):
        values=[r['delta'][k] for r in rows]
        stats[k]=dict(maximum=max(values),median=float(np.median(values)),p95=float(np.percentile(values,95)),worst_tick=rows[int(np.argmax(values))]['tick'])
    stats['mismatch']=[r['tick'] for r in rows if not r['delta']['index_same']]
    if case=='review':
        stats['applied_mismatch']=[r['tick'] for r in rows if r['selected']!=r['fp32']['index']]
        stats['applied_exact_controls']=sum(r['review']['triggered'] or r['delta']['controls_same'] for r in rows)
        stats['applied_worst_xy_m']=max(r['delta']['max_xy_m'] for r in rows if not r['review']['triggered'])
    print(stats)
    result=dict(model=refe.SHA,plan=PLAN,device=torch.cuda.get_device_name(),torch=str(torch.__version__),parts=parts,summary=stats,rows=rows)
    (folder/dest).write_text(json.dumps(result,allow_nan=False,separators=(',',':')))
if __name__=='__main__':run()
