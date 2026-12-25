"""Use 40 separate camera sets and their three recorded or alternative commands.
Test the score margin before considering a costlier or cheaper review policy.
"""
import json, hashlib, zipfile, time, os
os.environ['TANI_REFE_MODE']='reference'
from trt_runtime import Runtime, PLAN, REVIEW, MARGIN, refe
from commands import packet_at,tensor_hash
from precision import compare

def run():
    assert MARGIN==.0001
    root=refe.ROOT
    stage=json.loads((root/'evidence'/'pc25-staged-vision16-packed-l3.json').read_text())
    reference=json.loads((root/'evidence'/'pc24a-metrics.json').read_text())
    src=root/'spark-samples24.zip'
    assert hashlib.sha256(src.read_bytes()).hexdigest()==stage['fixture']==reference['summary']['fixture_sha256']
    assert stage['engine']['engine_sha256']==PLAN and stage['model']==refe.SHA
    def keyed(rows,mode):
        return {(r['source'],r['tick'],r['command']):r[mode] for r in rows}
    previous=keyed(stage['rows'],stage['mode'])
    native=keyed(reference['rows'],'fp32')
    engine=Runtime()
    rows=[]
    with zipfile.ZipFile(src) as z:
        data=json.loads(z.read('manifest.json'))
        for i,f in enumerate(data['frames']):
            packet=packet_at(z,data['sources'][f['source']],f)
            if i==0:engine.prepare(REVIEW,packet['calibration'])
            for cmd in refe.COMMANDS[:3]:
                packet['navigation']={'command':cmd}
                key=f['source'],f['tick'],cmd
                hashes=[]
                result=engine.predict(REVIEW,packet,lambda output:hashes.append(tensor_hash(output)))
                p=result['plan']
                r=p['review']
                assert p['profile']==REVIEW and len(hashes)==1 and r['engine_sha256']==PLAN
                ref=native[key]
                graph=previous[key]
                assert r['mixed_index']==graph['index']
                selected=dict(index=p['index'],value=p['predicted_score'],path=p['trajectory'],
                       controls=[result[k] for k in ('steer','throttle','brake')],sha256=hashes[0])
                expected=ref if r['triggered'] else graph
                assert all(expected[k]==selected[k] for k in ['controls','index','path','value','sha256'])
                rows.append(dict(source=f['source'],tick=f['tick'],command=cmd,recorded=cmd==f['nav']['command'],
                     **r,index=p['index'],native=ref['index'],vs_native=compare(ref,selected),
                     alternative_index=ref['index'] if r['triggered'] and r['separation_m']>.5 else graph['index']))
    assert len(rows)==120
    summary=dict(observations=40,commands=len(rows),rechecked=sum(r['triggered'] for r in rows),
        separation_checks=sum(r['triggered'] and r['separation_m']>.5 for r in rows),
        same_native=sum(r['index']==r['native'] for r in rows),same_controls=sum(r['vs_native']['controls_same'] for r in rows),
        separation_agreement=sum(r['alternative_index']==r['native'] for r in rows),
        worst_xy_m=max(r['vs_native']['max_xy_m'] for r in rows))
    print(summary)
    for r in rows:
        if r['mixed_index']!=r['native']:print(r)
    (root/'evidence'/'review-fixture-37.json').write_text(json.dumps(dict(summary=summary,rows=rows),allow_nan=False))
if __name__=='__main__':
    if not __debug__:raise SystemExit('Run with assertions enabled')
    run()
