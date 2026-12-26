"""The page with a look against the painted picture of the same moment (never shown to the page: it only got rules made from all of them together).
python pagelook.py list <clip> <folder of looks> <out.json> [every=3]                 ->  list for shoot.mjs
python pagelook.py compare <clip> <folder of looks> <folder with page pictures> <result.json> [sheet=<jpg>]   ->  mean difference (of 255), LPIPS, and the same for the plain film and for one rule for all"""
import sys, os, json, numpy as np, cv2, torch
from common import *
mode,c,folder,*rest=sys.argv[1:]; L=json.load(open(folder+'/list.json')); z=np.load(f'{WORK}{c}/scene.npz'); keys,t=z['keys'],z['time']; box=L['box']; LOOKS=[l for l in ('evening','night','rain','snow','sun','autumn') if os.path.isdir(f'{folder}/{l}')]
if mode=='list':
    out=rest[0]; every=int(rest[1].split('=')[1]) if len(rest)>1 else 3; F=L['film'][1::every]
    json.dump([dict(name=f'{l}-{k:05d}',t=float(t[int(np.flatnonzero(keys==k)[0])]-t[0]),look=l,mix=1,glass=False,detail=True) for k in F for l in ['filmed']+LOOKS],open(out,'w')); print(len(F),'moments',F)
else:
    import lpips; net=lpips.LPIPS(net='alex',verbose=False).eval(); P,out=rest[:2]; sheet=dict(a.split('=',1) for a in rest[2:]).get('sheet'); T=lambda a: torch.from_numpy(a[...,::-1].copy()).permute(2,0,1)[None].float()/127.5-1; R={}; rows={}
    for n in sorted(os.listdir(P)):
        l,k=n[:-4].split('-')
        if l=='filmed': continue
        a=cv2.imread(f'{P}/{n}'); f=cv2.imread(f'{P}/filmed-{k}{n[-4:]}'); y=cv2.imread(f'{folder}/{l}/{k}.png'); cut=lambda a: cv2.resize(a[box[1]:box[3],box[0]:box[2]],(y.shape[1],y.shape[0]),interpolation=cv2.INTER_AREA); a,f=cut(a),cut(f)
        with torch.no_grad(): q=[float(np.abs(a.astype(float)-y).mean()),float(net(T(a),T(y))),float(np.abs(f.astype(float)-y).mean()),float(net(T(f),T(y)))]
        R.setdefault(l,[]).append(q); rows.setdefault(k,{})[l]=(y,a)
    R={l:dict(zip(('difference','lpips','film_difference','film_lpips'),np.round(np.mean(v,0),3).tolist()),pictures=len(v)) for l,v in R.items()}; json.dump(R,open(out,'w'),indent=1); [print(l,v) for l,v in R.items()]
    if sheet:
        for l in R: cv2.imwrite(sheet.replace('.jpg',f'-{l}.jpg'),np.vstack([np.hstack([cv2.resize(q,(960,411),interpolation=cv2.INTER_AREA) for q in rows[k][l]]) for k in sorted(rows)[:4] if l in rows[k]]),[1,88])
