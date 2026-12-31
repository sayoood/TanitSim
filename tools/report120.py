"""Technical report of build 0.120 as one HTML file, with charts drawn from the measured data.
python tools/report120.py <data folder> <pictures folder> <out.html> [local]
data: facts120.json, signs3-<kind>-1.json, speed120.json, tests120.json. "local" adds the chapter with pictures of the filmed streets; they stay on the computer of their owner."""
import sys,os,json,base64,io,html
from PIL import Image
data,pics,out=sys.argv[1:4];local='local' in sys.argv[4:];here=os.path.dirname(os.path.abspath(__file__));J=lambda n:json.load(open(os.path.join(data,n),encoding='utf8'))
css=open(os.path.join(here,'../docs/report-118/report.css'),encoding='utf8').read()
INK,SOFT,GRID='#191919','#666666','#e3e7e9';BLUE,ORANGE,AQUA='#257de0','#f47230','#00b894'
F=J('facts120.json');SP=J('speed120.json');T=J('tests120.json')
S={k:J(f'signs3-{k}-1.json') for k in ('jam','works','breakdown')}
def pic(name,w=1400,q=84):
    im=Image.open(os.path.join(pics,name)).convert('RGB');im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS) if im.width>w else im;b=io.BytesIO();im.save(b,'JPEG',quality=q,optimize=True);return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
fig=lambda name,text,w=1400:f'<figure><img src="{pic(name,w)}" alt="{html.escape(text)}"><figcaption>{text}</figcaption></figure>'
pair=lambda a,b,text:f'<figure class="pair"><img src="{pic(a,900)}" alt=""><img src="{pic(b,900)}" alt=""><figcaption>{text}</figcaption></figure>'
grid=lambda names,text,c=3:f'<figure><div style="display:grid;grid-template-columns:repeat({c},1fr);gap:6px">'+''.join(f'<img src="{pic(n,760)}" alt="">' for n in names)+f'</div><figcaption>{text}</figcaption></figure>'
def table(head,rows,cls=''):return f'<table class="{cls}"><thead><tr>'+''.join(f'<th>{h}</th>' for h in head)+'</tr></thead><tbody>'+''.join('<tr>'+''.join(f'<td>{c}</td>' for c in r)+'</tr>' for r in rows)+'</tbody></table>'
txt=lambda x,y,s,size=12,fill=SOFT,anchor='start',w=400:f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{w}">{s}</text>'
# ---- plan of the map: old roads grey, new ones by kind
def plan():
    L=F['land']['lines'];old={r['id'] for r in F['ring']['lines']};P=[p for r in L for p in r['p']];x0,x1=min(p[0] for p in P),max(p[0] for p in P);y0,y1=min(p[1] for p in P),max(p[1] for p in P);W=900;k=(W-20)/(x1-x0);H=(y1-y0)*k+60
    q=lambda p:f'{10+(p[0]-x0)*k:.1f} {10+(y1-p[1])*k:.1f}';style={'motorway':(BLUE,3),'road':(ORANGE,1.7),'single':(AQUA,1.5),'track':('#6a4ce2',2.4)};s=''
    for r in sorted(L,key=lambda r:not r['old']):
        c,w=('#9aa5ab',1.4 if r['k']!='motorway' else 2.4) if r['old'] else style[r['k']]
        s+=f'<path d="M{" L".join(q(p) for p in r["p"])}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"/>'
    b=1000*k;s+=f'<path d="M{W-20-b:.1f} {H-14}h{b:.1f}" stroke="{INK}" stroke-width="1.5"/>'+txt(W-20-b/2,H-20,'1 km',11,INK,'middle')
    x=10
    for c,n in (('#9aa5ab','map of 0.119'),(BLUE,'new motorway'),(ORANGE,'new road or street'),(AQUA,'new single-track road'),('#6a4ce2','mixed off-road course')):s+=f'<path d="M{x} {H-14}h22" stroke="{c}" stroke-width="3.2"/>'+txt(x+28,H-10,n,12,INK);x+=38+len(n)*6.6
    return f'<svg viewBox="0 0 {W} {H:.0f}" role="img" aria-label="Plan of the large map">{s}</svg>'
# ---- hardest braking, each drive one dot, with and without signs
def braking():
    W,H,left=900,300,250;lo=max(9,max(-r['low'] for k in S for r in S[k]));X=lambda v:left+(W-left-30)*v/lo;s='';names={'jam':'Traffic jam','works':'Road works','breakdown':'Broken-down vehicle'}
    for v in range(0,int(lo)+1,2):s+=f'<path d="M{X(v):.1f} 26V{H-34}" stroke="{GRID}"/>'+txt(X(v),H-16,f'{v}',12,SOFT,'middle')
    s+=txt(W-30,H-1,'hardest braking of the own car, m/s²',12,SOFT,'end')
    for i,(k,n) in enumerate(names.items()):
        y=62+i*78;s+=txt(0,y+18,n,14,INK,w=600)
        for j,(on,c,l) in enumerate(((True,BLUE,'with signs'),(False,ORANGE,'without'))):
            v=sorted(-r['low'] for r in S[k] if r['signs']==on);yy=y+j*28;s+=txt(left-12,yy+4,l,12,SOFT,'end')
            for u in v:s+=f'<circle cx="{X(u):.1f}" cy="{yy}" r="5" fill="{c}" fill-opacity=".75" stroke="#fff" stroke-width="1.2"/>'
            m=sum(v)/len(v);s+=f'<path d="M{X(m):.1f} {yy-10}v20" stroke="{INK}" stroke-width="2.2"/>'
    return f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Hardest braking with and without electronic signs">{s}</svg>'
# ---- one day: four small charts with the same hours
def day():
    D=F['day'];W,h,gap,left=900,74,26,250;rows=[('Height of the sun','degrees',1,(-20,82)),('Traffic','1 = usual number of vehicles',2,(0,1.55)),('Rain (line), water on the road (area)','share of the strongest',4,(0,1.25)),('Air','°C',6,None)];s='';H=len(rows)*(h+gap)+22;X=lambda c:left+(W-left-20)*c/24
    for i,(n,u,c,r) in enumerate(rows):
        v=[d[c] for d in D];a,b=r or (min(v)-1,max(v)+4);top=i*(h+gap)+8;Y=lambda q:top+h-(q-a)/(b-a)*h
        for q in range(0,25,6):s+=f'<path d="M{X(q):.1f} {top}v{h}" stroke="{GRID}"/>'
        s+=txt(0,top+16,n,13.5,INK,w=600)+txt(0,top+33,u,11.5)
        if a<0<b:s+=f'<path d="M{left} {Y(0):.1f}H{W-20}" stroke="#9aa5ab" stroke-dasharray="3 3"/>'+txt(left-8,Y(0)+4,'0',11,SOFT,'end')
        if c==4:s+=f'<path d="M{X(0):.1f} {Y(0):.1f} '+' '.join(f'L{X(d[0]):.1f} {Y(d[5]):.1f}' for d in D)+f' L{X(24):.1f} {Y(0):.1f}Z" fill="{BLUE}" fill-opacity=".22"/>'
        s+=f'<path d="M'+' L'.join(f'{X(d[0]):.1f} {Y(d[c]):.1f}' for d in D)+f'" fill="none" stroke="{BLUE}" stroke-width="2"/>'
        k=max(range(len(v)),key=lambda j:v[j]);s+=txt(X(D[k][0]),max(top+10,Y(v[k])-6),f'{v[k]:.0f}' if c in(1,6) else f'{v[k]:.2f}',11.5,INK,'middle')
    for q in range(0,25,6):s+=txt(X(q),H-4,f'{q}:00',12,SOFT,'middle')
    return f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Sun, traffic, rain and temperature over one day">{s}</svg>'
stat=lambda k,on,f:[f(r) for r in S[k] if r['signs']==on]
def signrows():
    R=[]
    for k,n in (('jam','Traffic jam'),('works','Road works, one lane closed'),('breakdown','Broken-down vehicle')):
        for on in (True,False):
            low=stat(k,on,lambda r:-r['low']);t=stat(k,on,lambda r:r['ttc']);h=stat(k,on,lambda r:r['hard']);c=stat(k,on,lambda r:r['contacts']>0);R.append([n if on else '','with' if on else 'without',f'{sum(low)/len(low):.1f}',f'{max(low):.1f}',f'{sum(h)/len(h):.1f} s',f'{min(t):.1f} s' if min(t)>0 else 'contact',f'{sum(c)} of {len(c)}'])
    return R
exec(open(os.path.join(here,'report120-text.py'),encoding='utf8').read())
doc=f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TaniWorld 0.120, technical report</title><style>{css}section.flow{{break-before:auto;margin-top:34px}}h1,h2,.lead{{break-after:avoid}}@media print{{section.flow{{margin-top:12mm}}}}</style></head><body>{body()}</body></html>'
open(out,'w',encoding='utf8',newline='\n').write(doc);print(out,round(len(doc)/1e6,1),'MB')
