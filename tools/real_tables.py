"""Tables of the filmed streets for the technical report, from the measured files only.
python tools/real_tables.py <work folder of real/> <data.json of the report> [data folder of the virtual cameras: clip=folder ...]
Adds D.real (numbers) and D.tables.realDrives, realTraining, realFine, realFidelity, realData. What was not measured is not written, so that the report build stops there."""
import sys, os, json, numpy as np
work,out,*sets=sys.argv[1:]; N=dict(village='Village',city='City'); load=lambda p: json.load(open(p,encoding='utf8')) if os.path.exists(p) else {}
D=load(out); T=D.setdefault('tables',{}); F=load('docs/paper-119/facts.json'); B={c:load(f'{work}/{c}/bench-all.json') for c in N}; R={c:load(f'{work}/{c}/fidelity.json') for c in N}
D['real']={k+n:F[c][q] for c,k in (('village','v'),('city','c')) if c in F for n,q in (('Pixel','pixel'),('Road','road'))}
if all(c in F for c in N):
    r=lambda n,k,u='': [n]+[f"{F[c][k]}{u}" for c in N]
    T['realDrives']=dict(head=['']+list(N.values()),rows=[r('Length','seconds',' s'),r('Way','metres',' m'),r('Pictures used for learning','pictures'),r('Moving vehicles, people and bikes','moving'),r('Parked vehicles','parked'),r('People who wait','waiting'),r('Error of the camera path','pixel',' pixels'),r('Road surface, middle error at independent points','road',' cm')])
def mean(c,world,part,m,k): v=[x[m][k] for x in B[c].get('world:'+world,{}).get(part,{}).values() if m in x and k in x[m]]; return np.mean(v) if v else None
rows=[]
for name,w,m in (('Nearest film picture','ours','nearest picture'),('Optical flow between two film pictures','ours','optical flow'),('Film pictures moved through our distances','ours','depth warping'),('3DGS','gs','points'),('3DGS-MCMC','mcmc','points'),('Our points only','ours','points'),('<b>Our points and fine structure</b> (in the build)','ours','fine')):
    q=[[mean(c,w,'left',m,k) for k in ('psnr','ssim','lpips')] for c in N]
    if all(v is not None for a in q for v in a): rows.append([name]+[f'{a[0]:.1f} dB / {a[1]:.3f} / {a[2]:.3f}' for a in q])
if len(rows)==7: T['realFine']=dict(dense=True,head=['Method']+[f'{n}: PSNR / SSIM / LPIPS' for n in N.values()],rows=rows,note='Film pictures that were left out of everything. The nearest used pictures are 0.1 s before and after. PSNR and SSIM: more is better. LPIPS (difference as people see it): less is better.')
q=[load(f'{work}/{c}/{w}/report.json') for c,w in (('village','v1'),('city','v1'))]; a=[load(f'{work}/{c}/{w}/report.json') for c,w in (('village','a2'),('city','a1'))]
if all(q) and all(a): T['realTraining']=dict(head=['']+list(N.values()),rows=[['Points of the still street']+[f"{x['points']/1e6:.1f} million" for x in q],['Points of the road users']+[f"{x['points']/1e3:.0f} thousand" for x in a],['Training of the road users']+[f"{x['seconds']/60:.0f} min" for x in a]],note='One RTX 4060 with 8 GB.')
if all(R.values()): T['realFidelity']=dict(head=['Live page against unused film pictures']+list(N.values()),rows=[[n]+[f.format(R[c][k]) for c in N] for n,k,f in (('Pictures','pictures','{}'),('PSNR','psnr','{:.1f} dB'),('SSIM','ssim','{:.3f}'),('LPIPS','lpips','{:.3f}'))]+[[n]+['{also} of {film}'.format(**R[c]['found'].get(k,dict(also=0,film=0))) for c in N] for n,k in (('Vehicles that a detector finds in the film, found again','vehicle'),('People, found again','person'))])
rows=[]
for s in sets:
    c,d=s.split('=',1); q=load(d+'/quality.json')
    if not q: continue
    p=lambda v,u=100: '–' if v is None else f'{v*u:.0f} %'; rows.append([f'<b>{N[c]}: real film</b>','100 %',p(q['film']['found']),p(q['film']['false_alarms']),'–','1.00'])
    sets_=[('as filmed',lambda s:s=='original'),('1 m beside',lambda s:s=='shift_1m'),('other weather and light',lambda s:s in ('night','rain','snow','evening','autumn','sun_low')),('random changes',lambda s:s.startswith('varied'))]
    for name,ok in sets_:
        for group,ks in (('front',('front_main','front_tele','front_wide')),('side and rear',('left_front','right_front','left_back','right_back','rear'))):
            v=[cams[k] for s_,cams in q['scenarios'].items() if ok(s_) for k in ks if k in cams]; m=lambda k: (lambda l: float(np.mean(l)) if l else None)([x[k] for x in v if x[k] is not None]); rows.append([f'{N[c]}: {name}, {group} cameras',p(m('support')),p(m('found')),p(m('false_alarms')),'–' if m('cameras') is None else f"{m('cameras'):.1f}",'–' if m('sharp') is None else f"{m('sharp'):.2f}"])
if rows: T['realData']=dict(dense=True,head=['Drive','Film support','Detector finds','Other boxes','Cameras differ (0 to 255)','Sharpness'],rows=rows,note='Detector finds: share of the labelled road users. Other boxes: share of its boxes that fit no label. The real film is the reference.')
# the painters of the new street (painters.py) and the looks (lookfield.py)
q=load(f'{work}/nbv/painters4.json')
if q: k=lambda x: f"{x['kid'][0]:.0f} ± {x['kid'][1]:.0f}"; T['realPainters']=dict(head=['23 pictures of the new village street','Way in','Way back','Sharpness (film = 1)'],rows=[[n,k(q[m]['in']),k(q[m]['back']),f"{q[m]['all']['sharp']:.2f}"] for n,m in (('Film pixels carried over (our C++ program)','pixels'),('Nano Banana on our drawn view','nano'),('<b>Film pixels where they exist, Nano Banana elsewhere</b> (in the build)','hybrid'))],note=f"Kernel distance to the film (times 1000), less is better. Film against film: {q['film against film']['kid'][0]:.0f}.")
q=load(f'{work}/village/field.json')
if q: k=lambda x: f"{x['difference']:.1f} / {x['lpips']:.3f}"; T['realLooks']=dict(dense=True,head=['Look','Film as it is','One rule for the street','One rule per half metre','With contrast','<b>With our small network</b> (in the build)'],rows=[[n]+[k(q[l][m]) for m in ('film','one','field','contrast','both')] for l,n in (('evening','Evening'),('night','Night'),('rain','Rain'),('snow','Snow'),('autumn','Autumn')) if l in q and 'both' in q[l]],note=f"Difference to painted pictures that the rules never saw ({len(q['held'])} per look): mean of 255 / LPIPS. Less is better.")
q=load(f'{work}/village/tar.json')
if q:
    f=lambda v: [f'{x:.1f}' for x in v[1:5]]; T['realTar']=dict(dense=True,head=['Contrast of the road in percent, by size of the grains']+[f'{a} to {b} mm' for a,b in q['sizes'][1:5]],rows=[['Film picture']+f(q['film'])]+[[n+w]+f(q['looks'][l][k]) for l,n in (('evening','Evening'),('night','Night'),('rain','Rain'),('autumn','Autumn')) if l in q['looks'] for k,w in (('painted',', painted sharp'),('page',', live page'))],note=f"Road from above, 4.5 to 7.5 m in front of the camera, median of {q['pictures']} places (real/tar.py).")
json.dump(D,open(out,'w',encoding='utf8'),indent=1,ensure_ascii=False); print({k:len(T[k]['rows']) for k in T if k.startswith('real')},'missing',[k for k in ('realDrives','realTraining','realFine','realFidelity','realData','realPainters','realLooks','realTar') if k not in T])
