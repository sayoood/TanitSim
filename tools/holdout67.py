"""Evaluate the PC backend in alternating order against archived native outputs."""
from pathlib import Path
import runpy,json,zipfile,sys
api=runpy.run_path(str(Path(__file__).with_name('engine-test.py')))
import torch,precision as p
from commands import packet_at,valid_rig
root,digest=api['root'],api['digest']
ev=root/'evidence'
@torch.inference_mode()
def measure(variant):
    refpath=ev/'pc24a-metrics.json'
    fp32=json.loads(refpath.read_text())
    summary=fp32['summary']
    assert p.refe.SHA==summary['model'] and torch.cuda.get_device_name()==summary['device']
    assert summary['torch']==str(torch.__version__)
    fixture=root/'spark-samples24.zip'
    scale=json.loads((ev/'scales67.json').read_text())
    assert digest(fixture)==summary['fixture_sha256']==scale['fixture']
    lookup={(r['source'],r['tick'],r['command']):r['fp32'] for r in fp32['rows']}
    p.refe.model.backbone=torch.nn.Identity()
    torch.cuda.empty_cache()
    engines=dict(mixed=api['Trt']('vision16-packed-l3'),candidate=api['Trt']('vision67-'+variant+'-l3'))
    assert engines['mixed'].info['engine_sha256']=='1519de8d7d28ece31733392a94e27f364a0680d24296b41e52774e3aff7e33cd'
    assert engines['candidate'].info['export']['scale_source']==digest(ev/'scales67.json')
    rows=[]
    with zipfile.ZipFile(fixture) as z:
        data=json.loads(z.read('manifest.json'))
        for i,f in enumerate(data['frames']):
            if i in scale['indices']:continue
            src={'config':{},**data['sources'][f['source']]}
            assert valid_rig(src['rig'])
            packet=packet_at(z,src,f)
            if not rows:
                for _ in range(3):
                    for engine in engines.values():p.observe(packet,engine)
            order=list(engines)[::(-1 if len(rows)//3%2 else 1)]
            results={key:dict(p.observe(packet,engines[key])) for key in order}
            for cmd in results['mixed']:
                ref=lookup[(f['source'],f['tick'],cmd)]
                event=dict(frame=i,source=f['source'],tick=f['tick'],first=order[0],recorded=cmd==f['nav']['command'],command=cmd)
                for key in engines:
                    row=results[key][cmd]
                    row['vs_fp32']=p.compare(ref,row)
                    event[key]=row
                rows.append(event)
    assert len(rows)==96 and len(set(r['frame'] for r in rows))==32
    stats={key:{'all':p.stats(rows,key),'recorded':p.stats([r for r in rows if r['recorded']],key)} for key in engines}
    print(json.dumps({key:{k:v for k,v in s['all'].items() if k not in ('steer_delta','last_xy_m','score_delta')} for key,s in stats.items()},indent=2))
    report=dict(summary=stats,reference=digest(refpath),model=p.refe.SHA,device=summary['device'],fixture=scale['fixture'],
        torch=summary['torch'],calibration_indices=scale['indices'],engines={k:v.info for k,v in engines.items()},rows=rows)
    (ev/('holdout67-'+variant+'.json')).write_text(json.dumps(report,allow_nan=False))
if __name__=='__main__':
    variant=sys.argv[1] if len(sys.argv)>1 else 'fp8'
    assert variant in ('fp8','mlp8')
    measure(variant)
