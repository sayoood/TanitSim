"""Figures and numbers of the technical report about the camera converter. Reads only measured files, writes nothing by hand.
   python tools/convert-report.py <folder with proof, day, fine, night> [report folder]      writes figures/*.pdf, values.tex, film.json"""
import glob,json,os,sys
import numpy as np
import matplotlib;matplotlib.use('Agg')
import matplotlib.pyplot as plt
work=sys.argv[1];out=sys.argv[2] if len(sys.argv)>2 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','docs','report-convert');fig=out+'/figures';os.makedirs(fig,exist_ok=True)
R=json.load(open(work+'/proof/result.json'));D={k:json.load(open(f'{work}/{k}/drive-result.json')) for k in ('day','fine','night') if os.path.exists(f'{work}/{k}/drive-result.json')}
ink,mut,grid='#1F2A30','#5F6E75','#DDE3E6';blue,orange,green,yellow='#2A78D6','#EB6834','#1BAF7A','#EDA100'
plt.rcParams.update({'font.family':'Segoe UI','font.size':8.5,'axes.edgecolor':grid,'axes.labelcolor':ink,'xtick.color':mut,'ytick.color':mut,'text.color':ink,'axes.spines.top':False,'axes.spines.right':False,'axes.grid':True,'grid.color':grid,'grid.linewidth':.6,'axes.axisbelow':True,'xtick.major.size':0,'ytick.major.size':0,'pdf.fonttype':42,'axes.titlesize':9,'axes.titleweight':'semibold','axes.titlelocation':'left'})
V={};v=lambda k,x:V.__setitem__(k,str(x));f1=lambda x:f'{x:.1f}';f2=lambda x:f'{x:.2f}';sg=lambda x,n=1:f'{x:+.{n}f}'.replace('-','--') if False else f'{x:+.{n}f}'
save=lambda n:(plt.savefig(f'{fig}/{n}.pdf',bbox_inches='tight',pad_inches=.02),os.makedirs(work+'/figures',exist_ok=True),plt.savefig(f'{work}/figures/{n}.png',dpi=150,bbox_inches='tight',pad_inches=.02),plt.close())

# noise: strength against the camera itself, with the two controls
N=R['noise'];names={'phone-day':'Phone 4K, clouds → IMX490','phone-night':'Phone 4K, street lamps → IMX490','dashcam-night':'Dashcam 1080p, street lamps → OX03C10','phone-small':'Phone 4K, dusk → AR0820'}
fg,ax=plt.subplots(1,2,figsize=(7.1,2.55),gridspec_kw={'wspace':.24})
r=N['phone-day']['rows'];x=[q['level'] for q in r];a=ax[0];a.axhspan(.95,1.05,color=green,alpha=.13,lw=0)
for key,c,n,dy in (('top',yellow,'whole noise on top',.05),('error',green,'converter',.07),('none',orange,'nothing added',-.12)):
    y=[1+q[key] for q in r];a.plot(np.sqrt(x),y,'-o',color=c,lw=1.8,ms=4,mec='white',mew=.8);a.text(np.sqrt(x[-1])+.02,y[-1]-.02,n,color=ink,fontsize=8,va='center')
a.set_xticks(np.sqrt([.01,.08,.18,.35,.55,.92]),['1','8','18','35','55','92']);a.set_xlim(.05,1.32);a.set_ylim(.4,1.6);a.set_xlabel('brightness of the field, % of white');a.set_title('Strength of the noise, 1 = the camera itself')
a=ax[1];a.axhspan(.9,1.1,color=green,alpha=.13,lw=0);fr=(np.arange(12)+.5)/24
for (n,q),c in zip(N.items(),(green,blue,orange,yellow)):
    s=np.array([z['spectrum'] for z in q['rows'] if z['video']<1]);m=s.mean(0);a.fill_between(fr,s.min(0),s.max(0),color=c,alpha=.14,lw=0);a.plot(fr,m,color=c,lw=1.6,label=names[n])
a.set_ylim(.8,1.28);a.set_xlabel('spatial frequency, cycles per pixel');a.set_title('Spectrum of the noise, 1 = the camera itself');a.legend(frameon=False,fontsize=7,loc='upper left',ncol=1,handlelength=1.4,labelspacing=.25);save('fig-noise')
cov=[z for q in N.values() for z in q['rows'] if z['video']<1];un=[z for q in N.values() for z in q['rows'] if z['video']>=1]
v('noise/worst',f2(100*max(abs(z['error']) for z in cov)));v('noise/fields',len(cov));v('noise/open',f1(100*max(z['error'] for z in un)) if un else '0');v('noise/openspec',f1(100*(max(max(z['spectrum']) for z in un)-1)) if un else '0');v('noise/speclow',f1(100*(1-min(min(z['spectrum']) for z in cov))));v('noise/spechigh',f1(100*(max(max(z['spectrum']) for z in cov)-1)));v('noise/kl',f'{max(z["kl"] for z in cov):.3f}')
v('noise/none',f'{-100*max(z["none"] for z in cov):.0f}');v('noise/noneworst',f'{-100*min(z["none"] for z in cov):.0f}');d=[z for z in N['phone-day']['rows'] if z['video']<1];v('noise/toplow',f'{100*min(z["top"] for z in d):.0f}');v('noise/tophigh',f'{100*max(z["top"] for z in d):.0f}')

# sharpness: promised by the certificate against measured
fg,ax=plt.subplots(1,3,figsize=(7.1,2.35),gridspec_kw={'wspace':.42,'width_ratios':[1,1,1]});a=ax[0];a.plot([.3,1.1],[.3,1.1],color=mut,lw=.8,ls=(0,(4,3)))
for (n,q),c,l in zip(R['lens'].items(),(blue,green,orange,yellow),('Phone 4K → IMX490','GoPro 4K → OX03C10','Dashcam 4K → AR0820','Dashcam 1080p → OX03C10')):a.scatter([e['promised'] for e in q['edges']],[e['converted']/e['direct'] for e in q['edges']],s=22,color=c,edgecolor='white',lw=.7,label=l,zorder=3)
a.set_xlim(.33,1.1);a.set_ylim(.33,1.1);a.set_xticks([.4,.6,.8,1],['40','60','80','100']);a.set_yticks([.4,.6,.8,1],['40','60','80','100']);a.set_xlabel('promised by the certificate, %');a.set_title('MTF50, measured %');a.legend(frameon=False,fontsize=6.4,loc='upper left',handletextpad=.1,labelspacing=.25,borderpad=0)
E_=[(e['promised'],e['converted']/e['direct']) for q in R['lens'].values() for e in q['edges']];v('mtf/covered',f1(100*max(abs(m-1) for p,m in E_ if p>.995)));v('mtf/promise',f1(100*max(abs(m-p) for p,m in E_)));v('mtf/edges',len(E_));v('mtf/ncovered',sum(p>.995 for p,_ in E_))
v('place/rms',f'{max(q["rms"] for q in R["lens"].values()):.3f}');v('place/max',f'{max(q["largest"] for q in R["lens"].values()):.2f}');v('place/spots',sum(q['spots'] for q in R['lens'].values()));v('place/control',f'{min(q["control"] for q in R["lens"].values()):.0f}');v('place/controlmax',f'{max(q["control"] for q in R["lens"].values()):.0f}')
a=ax[1];S=R['rows'];X=[S[k]['px_ms'] for k in S];a.plot(X,[S[k]['still'] for k in S],'-o',color=orange,lw=1.8,ms=4,mec='white',mew=.8);a.plot(X,[S[k]['edge'] for k in S],'-o',color=green,lw=1.8,ms=4,mec='white',mew=.8);a.set_ylim(-1,31);a.set_xlim(.3,4.9);a.text(X[1]-.25,S['1.2']['still']+1.5,'rows left\nas filmed',fontsize=7.6,ha='right');a.text(X[1]-.1,2.2,'converter',fontsize=7.6);a.set_xlabel('speed of the pole, pixels per ms');a.set_title('Moving pole, error in px')
v('rows/ms',f2(max(abs(S[k]['rows_converted']-S[k]['rows_direct']) for k in S)));v('rows/px',f2(S['2.4']['edge']));v('rows/stillpx',f1(S['2.4']['still']));v('rows/stillms',f1(S['2.4']['rows_still']-S['2.4']['rows_direct']));v('rows/direct',f1(S['2.4']['rows_direct']));v('rows/blur',f1(100*max(abs(S[k]['blur'][1]/S[k]['blur'][0]-1) for k in S)));v('rows/blurstill',f'{100*(1-S["2.4"]["blur"][2]/S["2.4"]["blur"][0]):.0f}')
info={};[info.update(json.load(open(f))) for f in sorted(glob.glob(work+'/proof/info-*.json'),key=os.path.getmtime)];pm=1.2*info['sideways']['f']/1000;v('side/rms',f2(R['sideways']['rms']));v('side/ms',f2(R['sideways']['rms']/pm))
a=ax[2];K=R['colour'];keys=list(K);y=np.arange(len(keys));a.barh(y,[K[k]['mean'] for k in keys],height=.62,color=[green if K[k]['mean']<2 else orange for k in keys]);a.axvline(2,color=ink,lw=1,ls=(0,(4,3)));a.set_yticks(y,[k.replace(' day',', day').replace(' led',', LED') for k in keys]);a.invert_yaxis();a.set_xlim(0,2.6);a.grid(axis='y',visible=False);a.set_title('Colour, mean ΔE$_{2000}$')
for i,k in enumerate(keys):a.text(K[k]['mean']-.05,i,f'{K[k]["mean"]:.2f}',va='center',ha='right',fontsize=7.2,color='white',weight='semibold')
save('fig-place');v('colour/low',f2(min(q['mean'] for q in K.values())));v('colour/high',f2(max(q['mean'] for q in K.values())));v('colour/over',', '.join(k for k in keys if K[k]['mean']>=2));v('colour/overn',sum(K[k]['mean']>=2 for k in keys));v('colour/n',len(keys));v('colour/worst',f'{max(q["worst"] for q in K.values()):.0f}');v('colour/chiplow',f1(min(q['camera'] for q in K.values())));v('colour/chiphigh',f1(max(q['camera'] for q in K.values())))
q=R['emva']['imx490'];v('emva/gain',f'{q["gain"]:.3f}');v('emva/dark',f'{q["dark"]:.3f}');v('emva/range',f1(q['range']));v('emva/snr',f1(q['peak_snr']));v('emva/lin',f2(100*q['linearity']));v('emva/thr',f2(q['threshold']))
for k in('ar0233','auto1h1'):v(f'emva/{k}',f1(R['emva'][k]['range']))
v('raw/pixels',f'{sum(q["pixels"] for q in R["raw"].values())/1e6:.1f}');v('raw/wrong',sum(q['wrong'] for q in R['raw'].values()));v('dev/same',f1(100*min(q['same'] for q in R['develop'].values())));v('dev/largest',max(q['largest'] for q in R['develop'].values()))

# whole drives: light, and raw numbers at eight levels of light
label={'day':'Day, phone 1080p','fine':'Day, phone 4K','night':'Night, phone 1080p'};col={'fine':'#C2447A','day':'#A07800','night':'#4F46C8'};to={'day':'OX03C10','fine':'OX03C10','night':'AR0233'}
D={k:D[k] for k in('fine','day','night') if k in D};LUX=[5,15,30,100,300,1000,3000,10000];tl=['5','15','30','100','300','1,000','3,000','10,000'];num=lambda n:f'{n:,}'.replace(',','\\,')
fg,ax=plt.subplots(1,2,figsize=(7.1,2.6),gridspec_kw={'wspace':.24,'width_ratios':[1,1.15]});a=ax[0];b=ax[1];b.axhspan(.9,1.5,color=green,alpha=.13,lw=0);film={}
for i,(k,d) in enumerate(D.items()):
    W=d['rows'];m={n:np.mean([r[n]['mean'] for r in W]) for n in('full','still','resize')}
    for j,(n,c) in enumerate((('full',green),('still',blue),('resize',orange))):a.barh(i*4+j,m[n],height=.8,color=c);a.text(m[n]+.3,i*4+j,f1(m[n]),va='center',fontsize=7.4)
    for n in m:v(f'{k}/{n}',f1(m[n]));v(f'{k}/{n}db',f1(np.mean([r[n]['psnr'] for r in W])));v(f'{k}/kl{n}',f'{np.mean([r["detail_kl"][n] for r in W]):.3f}')
    v(f'{k}/used',f'{100*np.mean([r["used"] for r in W]):.0f}');v(f'{k}/pictures',len(W));c=d['certificate'];v(f'{k}/certsharp',f'{100*c["sharpness"]:.0f}');v(f'{k}/sigma',f2(d['study']['sharp']['sigma']));v(f'{k}/toldsigma',f2(d['told']['sigma']))
    y,z=[],[]
    for lux in LUX:
        q=[r[f'raw{lux}'] for r in W];y.append(np.mean([t['converted']/t['pair'] for t in q]));z.append(np.mean([t['resize']/t['pair'] for t in q]));v(f'{k}/raw{lux}',f2(y[-1]));v(f'{k}/rawresize{lux}',f1(z[-1]));v(f'{k}/noise{lux}',f'{100*(np.mean([t["noise_converted"]/t["noise_direct"] for t in q])-1):+.0f}');v(f'{k}/level{lux}',f1(100*max(abs(t['level']-1) for t in q)))
    b.plot(LUX,y,'-o',color=col[k],lw=1.8,ms=4,mec='white',mew=.8,label=label[k]);b.plot(LUX,z,'--',color=col[k],lw=1,alpha=.75);film[k]=[[l,round(float(q),3)] for l,q in zip(LUX,y)];film[k+'resize']=[[l,round(float(q),3)] for l,q in zip(LUX,z)];ok=[l for l,q in zip(LUX,y) if q<=1.5];v(f'light/{k}',num(max(ok)) if ok else '--')
a.set_yticks([i*4+1 for i in range(len(D))],[label[k].replace(', ',',\n')+'\n→ '+to[k] for k in D],fontsize=7.6);a.invert_yaxis();a.set_xlim(0,1.18*max(np.mean([r['resize']['mean'] for r in d['rows']]) for d in D.values()));a.grid(axis='y',visible=False);a.set_title('Light, mean error in steps of 255')
for n,c in(('converter',green),('without movement',blue),('plain resize',orange)):a.scatter([],[],s=26,marker='s',color=c,label=n)
a.legend(frameon=False,fontsize=7,loc='upper center',bbox_to_anchor=(.4,-.1),ncol=3,handletextpad=.1,columnspacing=1)
b.plot([],[],'--',color=mut,lw=1,label='plain resize');b.set_xscale('log');b.set_yscale('log');b.set_xticks(LUX,tl,fontsize=7.4);b.set_yticks([1,1.5,2,3,5,10,20],['1','1.5','2','3','5','10','20']);b.minorticks_off();b.set_ylim(.92,26);b.legend(frameon=False,fontsize=7,loc='upper left');b.set_xlabel('light on the street, lux');b.set_title('Raw numbers, 1 = the camera against itself');save('fig-drive')
# the certificate against the truth
fg,ax=plt.subplots(1,2,figsize=(7.1,2.6),gridspec_kw={'wspace':.24});a=ax[0];lim=(.95,30);a.plot(lim,lim,color=mut,lw=.8,ls=(0,(4,3)));a.fill_between([.95,1.5],1.5,30,color=orange,alpha=.16,lw=0);a.text(1.0,22,'missed',fontsize=7.4,color=ink);b=ax[1]
for k in D:
    Q=np.load(f'{work}/{k}/drive-result-parts.npz');say=np.concatenate([Q[l][0] for l in Q.files]);was=np.concatenate([Q[l][1] for l in Q.files]);e=np.geomspace(1,28,14);m=np.array([(np.sqrt(p*q),*np.quantile(was[(say>=p)&(say<q)],[.1,.5,.9])) for p,q in zip(e,e[1:]) if ((say>=p)&(say<q)).sum()>200]);a.fill_between(m[:,0],m[:,1],m[:,3],color=col[k],alpha=.13,lw=0);a.plot(m[:,0],m[:,2],color=col[k],lw=1.6,label=label[k])
    miss,wrong,said,true,inside=[],[],[],[],[]
    for lux in LUX:
        s_,w_,_,_,pa,pc=Q[str(lux)][:6];C_=s_<=1.5;miss.append(100*(C_&(w_>1.5)).mean());wrong.append(100*((~C_)&(w_<=1.5)).mean());said.append(100*C_.mean());true.append(100*(w_<=1.5).mean());inside.append(np.sqrt((pc[C_]**2).sum()/max(1e-9,(pa[C_]**2).sum())) if C_.sum()>50 else np.nan);v(f'cert/{k}{lux}',f1(miss[-1]));v(f'cert/{k}{lux}false',f'{wrong[-1]:.0f}');v(f'cert/{k}{lux}said',f'{said[-1]:.0f}');v(f'cert/{k}{lux}true',f'{true[-1]:.0f}');v(f'cert/{k}{lux}inside',f2(inside[-1]))
    v(f'cert/{k}worst',f1(max(miss)));v(f'cert/{k}worstfalse',f'{max(wrong):.0f}');v(f'cert/{k}insideworst',f2(np.nanmax(inside)));v(f'cert/{k}parts',num(len(say)));v(f'cert/{k}ratio',f1(np.median(say/was)));b.plot(LUX,true,'--',color=col[k],lw=1.2);b.plot(LUX,said,'-o',color=col[k],lw=1.8,ms=4,mec='white',mew=.8)
a.set_xscale('log');a.set_yscale('log');t=[1,1.5,2,3,5,10,20];a.set_xticks(t,[str(q) for q in t]);a.set_yticks(t,[str(q) for q in t]);a.minorticks_off();a.set_xlim(*lim);a.set_ylim(*lim);a.legend(frameon=False,fontsize=7,loc='upper left',bbox_to_anchor=(.15,1));a.set_xlabel('error that the converter states');a.set_title('True error of every part of the picture')
b.plot([],[],'--',color=mut,lw=1.2,label='truth');b.plot([],[],'-o',color=mut,lw=1.8,ms=4,mec='white',mew=.8,label='stated by the converter');b.set_xscale('log');b.set_xticks(LUX,tl,fontsize=7.4);b.minorticks_off();b.set_ylim(0,104);b.legend(frameon=False,fontsize=7,loc='upper right');b.set_xlabel('light on the street, lux');b.set_title('Share of the picture inside the limit, %');save('fig-light')
q=[e['promised'] for n,q in R['lens'].items() if '0820' in str(q)+n or n=='dashcam-0820' for e in q['edges']] or [e['promised'] for e in list(R['lens'].values())[2]['edges']];v('dash/low',f'{100*min(q):.0f}');v('dash/high',f'{100*max(q):.0f}')
F=json.load(open(work+'/film.json')) if os.path.exists(work+'/film.json') else {}
F.update(light=film,noise={n:[[z['level'],1+z[k]] for z in N['phone-day']['rows']] for n,k in(('none','none'),('top','top'),('ours','error'))},rows={'before':f1(S['2.4']['still']),'after':f1(S['2.4']['edge'])});json.dump(F,open(work+'/film.json','w'),indent=1)
open(out+'/values.tex','w',encoding='utf8').write('% written by tools/convert-report.py\n'+''.join(f'\\expandafter\\def\\csname v:{k}\\endcsname{{{x}}}\n' for k,x in V.items()));print(len(V),'values');[print(k,x) for k,x in V.items()]
