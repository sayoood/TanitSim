"""Measured model sensitivity to the local vehicle reflections."""
import os, json, hashlib
os.environ['TANI_REFE_MODE']='reference'
import numpy as np
from trt_runtime import Runtime, PLAN, refe
from commands import valid_rig, execute
from precision import compare

folder=refe.ROOT/'evidence'
tags=['base','local']
def read(tag):
    return json.loads((folder/f'gloss-46-{tag}.json').read_text(encoding='utf-8-sig'))

def solve(engine, f, tag):
    p=f['packet']
    assert [c['name'] for c in p['cameras']]==list(refe.ORDER)
    assert valid_rig(p['cameras']) and f['tick']==p['tick'] and p['t_us']==round(f['tick']*1e6/60)
    data={c:(folder/('gloss-46-'+tag+'-'+f['label']+s+'.jpg')).read_bytes()
          for c,s in zip(refe.ORDER,['-f','-l','-r','-b'])}
    packet=dict(images=data,calibration=p['cameras'],t_us=p['t_us'],navigation=p['navigation'],ego=p['ego'])
    result=dict(jpeg=[hashlib.sha256(d).hexdigest() for d in data.values()])
    for name,runtime in [('native',None),('mixed',engine)]:
        plans=execute(packet,mixed=runtime)['plans']
        result[name]={}
        for v in plans:
            plan=v['plan']
            result[name][v['command']]=dict(index=plan['index'],value=plan['predicted_score'],path=plan['trajectory'],
                                              sha256=v['sha256'],controls=[v[k] for k in ('steer','throttle','brake')])
    return result

def main():
    a,b=map(read,tags)
    assert len(a['frames'])==len(b['frames'])==8
    for old,new in zip(a['frames'],b['frames']):
        assert not old['weather']['streetReflections'] and new['weather']['streetReflections']
        assert old['weather']==dict(new['weather'],streetReflections=False)
        for key in ('packet','label','tick','maps'):
            assert old[key]==new[key]
    engine=Runtime()
    rows=[]
    for i,f in enumerate(a['frames']):
        result={t:solve(engine,f,t) for t in tags}
        for t,source in zip(tags,[a,b]):
            assert result[t]['jpeg']==source['frames'][i]['digests'][2:]
        rows.append(dict(label=f['label'],command=f['packet']['navigation']['command'],tick=f['tick'],results=result))
        print(f['label'],f['tick'],flush=True)
    stats={}
    for label,first,m1,second,m2 in [('surface','base','native','local','native'),
                    ('mixedSurface','base','mixed','local','mixed'),('oldPrecision','base','native','base','mixed'),
                    ('newPrecision','local','native','local','mixed')]:
        for group in ('recorded','all'):
            pairs=[]
            for row in rows:
                choice=[row['command']] if group=='recorded' else refe.COMMANDS[:3]
                for cmd in choice:
                    a1=row['results'][first][m1][cmd]
                    b1=row['results'][second][m2][cmd]
                    pairs.append(dict(case=row['label']+' '+cmd,indices=[a1['index'],b1['index']],**compare(a1,b1)))
            s={k:sum(p[k] for p in pairs) for k in ('index_same','controls_same','raw_same','action_same','steer_same')}
            peak=max(pairs,key=lambda p:p['max_xy_m'])
            s.update(n=len(pairs),mismatches=[x['case'] for x in pairs if not x['index_same']],
                     max_xy_m=peak['max_xy_m'],case=peak['case'],indices=peak['indices'])
            stats[label+'_'+group]=s
    def matched(t):
        return sum(a==b for r in rows for a,b in zip(r['results']['base']['jpeg'],r['results'][t]['jpeg']))
    stats['exact_legacy_jpegs']=matched('local')
    print(stats)
    (folder/'gloss-46-plans.json').write_text(json.dumps(dict(model=refe.SHA,plan=PLAN,stats=stats,rows=rows),allow_nan=False))

if __name__=='__main__':main()
