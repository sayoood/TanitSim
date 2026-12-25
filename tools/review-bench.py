"""Exercise the actual mixed / native switch against saved independent references."""
import hashlib, json, os, time, zipfile
os.environ['TANI_REFE_MODE']='reference'
import numpy as np
from trt_runtime import Runtime, PLAN, REVIEW, MARGIN, refe
from commands import packet_at

def run():
    runtime=Runtime()
    folder=refe.ROOT/'evidence'
    results=[]
    for case in ['36-orchard','36-museum','31']:
        source=json.loads((folder/('route-audit-'+case+'.json')).read_text())
        assert source['model']==refe.SHA and source['plan']==PLAN
        actual=[]
        for name,digest in source['parts'].items():
            path=folder/name
            assert path.parent.resolve()==folder.resolve()
            with path.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==digest
            with zipfile.ZipFile(path) as z:
                meta=json.loads(z.read('manifest.json'))
                if not actual:runtime.prepare(REVIEW,meta['rig'])
                for f in meta['frames']:
                    if not f.get('result'):continue
                    target=source['rows'][len(actual)]
                    assert target['tick']==f['tick']
                    packet=packet_at(z,meta,f)
                    t=time.perf_counter()
                    out=runtime.predict(REVIEW,packet)
                    ms=(time.perf_counter()-t)*1000
                    plan=out['plan']
                    review=plan['review']
                    chosen=target['fp32' if review['triggered'] else 'fp16']
                    assert review['margin']==target['fp16']['margin'] and review['triggered']==(review['margin']<=MARGIN)
                    assert review['mixed_index']==target['fp16']['index']
                    assert review['second_index']==target['fp16']['second']
                    controls=[out[k] for k in ('steer','throttle','brake')]
                    assert plan['trajectory']==chosen['path'] and plan['predicted_score']==chosen['value']
                    assert plan['index']==chosen['index'] and controls==chosen['controls']
                    actual.append(dict(tick=f['tick'],ms=ms,source=plan['backend'],index=plan['index'],
                       matches_native=plan['index']==target['fp32']['index'],controls_native=controls==target['fp32']['controls'],
                       max_xy_m=0 if review['triggered'] else target['delta']['max_xy_m'],**review))
            print(case,'checked',len(actual),flush=True)
        assert len(actual)==len(source['rows'])
        times=np.array([v['ms'] for v in actual])
        summary=dict(case=case,count=len(actual),rechecked=sum(v['triggered'] for v in actual),
            native_indices=sum(v['matches_native'] for v in actual),native_controls=sum(v['controls_native'] for v in actual),
            worst_m=max(v['max_xy_m'] for v in actual),p50_ms=float(np.median(times)),p95_ms=float(np.percentile(times,95)),
            mean_ms=float(times.mean()),under100=int((times<100).sum()))
        print(summary,flush=True)
        results.append(dict(summary=summary,rows=actual))
        (folder/'review-bench-37.json').write_text(json.dumps(results,separators=(',',':'),allow_nan=False))

if __name__=='__main__':
    if not __debug__:raise SystemExit('Run with assertions enabled')
    run()
