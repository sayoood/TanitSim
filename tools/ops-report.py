"""Figures, tables and numbers of the report about the operation center. Reads only measured files in docs/report-ops/results.
   python tools/ops-report.py [--png]      Then: tectonic docs/report-ops/main.tex"""
import json,os,sys
import matplotlib;matplotlib.use('Agg')
import matplotlib.pyplot as plt
here=os.path.dirname(os.path.abspath(__file__));out=here+'/../docs/report-ops';fig=out+'/figures';os.makedirs(fig,exist_ok=True)
C,L,E,W=[json.load(open(f'{out}/results/{n}.json',encoding='utf8')) for n in('capacity','learn','engine','world')]
P=json.load(open(f'{out}/results/picture.json',encoding='utf8')) if os.path.exists(f'{out}/results/picture.json') else {}
ink,mut,grid='#1F2A30','#5F6E75','#DDE3E6';blue,orange,aqua='#257de0','#f47230','#00b894'
plt.rcParams.update({'font.family':'Segoe UI','font.size':8.5,'axes.edgecolor':grid,'axes.labelcolor':ink,'xtick.color':mut,'ytick.color':ink,'text.color':ink,'axes.spines.top':False,'axes.spines.right':False,'axes.spines.left':False,'axes.grid':True,'axes.grid.axis':'x','grid.color':grid,'grid.linewidth':.6,'axes.axisbelow':True,'axes.titlesize':8.5,'axes.titleweight':'bold','axes.titlelocation':'left','xtick.major.size':0,'ytick.major.size':0,'pdf.fonttype':42})
V={};v=lambda k,x:V.__setitem__(k,str(x));th=lambda n:f'{round(n):,}'.replace(',','\\,');f1=lambda x:f'{x:.1f}';pc=lambda x:f'{100*x:.0f}'
def save(n):
    plt.savefig(f'{fig}/{n}.pdf',bbox_inches='tight',pad_inches=.02)
    if '--png' in sys.argv:plt.savefig(f'{fig}/{n}.png',dpi=150,bbox_inches='tight',pad_inches=.02)
    plt.close()
write=lambda n,s:open(f'{out}/{n}','w',encoding='utf8',newline='\n').write(s)
esc=lambda s:s.replace('%','\\%').replace('&','\\&')
LIM={'L1':'red requests too late','L2':'amber requests too late','L3':'too much work','L4':'too many wrong releases','L5':'silent faults seen too late'}
cap=lambda k:C[k]['all']['n']
stop=lambda k:', '.join(LIM[q] for q in (C[k]['all']['stop'] or [])) or 'no limit broken up to the largest size'
# ---- how many systems for one operator
for k in C:v('cap/'+k,cap(k) or 'none');v('stop/'+k,stop(k))
ways=[k for k in('eyes80','eyes','own','team2','team3','team','team12','auto') if k in C];other=[k for k in('taxis','bots','humanoids','rush','night','storm','half','double','four','slow','fast') if k in C]
def table(keys):return '\n'.join(f"{esc(C[k]['name'])} & {cap(k) or 'none'} & {stop(k)}\\\\" for k in keys)+'\n'
write('tab-ways.tex',table(ways));write('tab-other.tex',table(other))
fg,ax=plt.subplots(1,2,figsize=(7.1,2.75),gridspec_kw={'wspace':.62,'width_ratios':[1,1]})
for a,keys,title in((ax[0],ways,'Ways to organise the work'),(ax[1],[k for k in ['team']+other],'Team of six under other conditions')):
    n=[cap(k) for k in keys];a.barh(range(len(keys)),n,height=.58,color=[blue if k!='team' else aqua for k in keys])
    top=max(max(n),10)
    for i,(k,x) in enumerate(zip(keys,n)):a.text(x+top*.02,i,str(x) if x else 'none',va='center',fontsize=8.5,fontweight='bold')
    a.set_yticks(range(len(keys)),[C[k]['name'].replace('Team of six, systems check themselves','Team of six (reference)').replace('Team of six, missions start without a click','Team of six, no click to start').replace('Own group, looks at each system every','Own group, look every').replace('Own group, systems check themselves','Own group, self-check') for k in keys]);a.invert_yaxis();a.set_xlim(0,top*1.18);a.set_title(title,x=-.72 if a is ax[0] else -.6)
save('fig-capacity')
fg,ax=plt.subplots(1,3,figsize=(7.1,2.05),gridspec_kw={'wspace':.28})
def curve(a,key,get,limit,title,color,name):
    l=C[key]['levels'];a.plot([q['n'] for q in l],[100*get(q) for q in l],color=color,lw=2,label=name);a.axhline(100*limit,color=mut,lw=1,ls=(0,(4,3)));a.set_title(title);a.set_xlabel('systems for one operator');a.grid(True,axis='y')
low=lambda q,k:(q[k].get('fit') or q[k])['low']
for key,color,name in(('own',orange,'own group'),('team2',blue,'team of two'),('team',aqua,'team of six')):
    curve(ax[0],key,lambda q:low(q,'red'),.95,'Red requests in 10 s, %',color,name);curve(ax[1],key,lambda q:q['busy']['high'],.70,'Share of time with work, %',color,name);curve(ax[2],key,lambda q:q['wrong']['high'],.02,'Wrong releases, %',color,name)
ax[0].set_ylim(80,100.6);ax[1].set_ylim(0,100);ax[2].set_ylim(0,5);ax[0].legend(frameon=False,fontsize=7.5,loc='lower left')
save('fig-limits')
t=C['team'];ref=next(q for q in t['levels'] if q['n']==cap('team'));v('ref/busy',pc(ref['busy']['p']));v('ref/peak',pc(ref['peak']));v('ref/perhour',f"{ref['perHour']:.2f}");v('ref/red',f"{100*low(ref,'red'):.1f}")
v('gain',f1(cap('team')/max(1,cap('own'))));sizes=[q['n'] for q in t['levels']];v('hours',th(80000))
# ---- learning
fg,ax=plt.subplots(1,2,figsize=(7.1,2.35),gridspec_kw={'wspace':1.38,'width_ratios':[.82,1.12]});c=L['curve'];x=range(len(c))
ax[0].fill_between(x,[q['low'] for q in c],[q['high'] for q in c],color=aqua,alpha=.22,lw=0);ax[0].plot(x,[q['value'] for q in c],color=aqua,lw=2,marker='o',ms=5,mec='white');ax[0].set_ylim(0,max(q['high'] for q in c)*1.12);ax[0].set_xticks(list(x),['start']+[str(i) for i in x if i]);ax[0].set_xlabel('week');ax[0].grid(True,axis='y');ax[0].grid(False,axis='x');ax[0].set_title(f"Contacts in {L['heldOut']} held-out cases")
for i in(0,len(c)-1):ax[0].text(i,c[i]['high']+max(q['high'] for q in c)*.03,f"{c[i]['value']:.0f}",ha='center',fontweight='bold')
by=sorted([(k,q) for k,q in L['by'].items() if q['before']>.5],key=lambda q:-q[1]['before'])[:9];SC=json.load(open(f'{out}/results/names.json',encoding='utf8')) if os.path.exists(f'{out}/results/names.json') else {}
for i,(k,q) in enumerate(by):ax[1].plot([q['after'],q['before']],[i,i],color=grid,lw=3,zorder=1);ax[1].scatter([q['before']],[i],s=34,color=orange,zorder=3,label='first software' if not i else None);ax[1].scatter([q['after']],[i],s=34,color=aqua,zorder=3,label='after the last release' if not i else None)
ax[1].set_yticks(range(len(by)),[SC.get(k,k) for k,_ in by],fontsize=7);ax[1].invert_yaxis();ax[1].set_title('Contacts by scenario, of 60',x=-.45);ax[1].set_xlim(-.8,31);ax[1].legend(frameon=False,fontsize=7,loc='lower right',handletextpad=.2);save('fig-learn')
R=L['R2'];H=L['harm'];S=L['road'];[v('learn/'+k,x) for k,x in {'fleets':L['fleets'],'weeks':L['weeks'],'held':L['heldOut'],'stress':L['stress'],'less':pc(R['value']),'low':pc(R['low']),'high':pc(R['high']),'harm':pc(H['value']),'harmlow':pc(H['low']),'harmhigh':pc(H['high']),'worse':L['R1']['worse'],'withdrawn':L['withdrawn'],'released':L['released'],'pace':f"{100*(L['pace']-1):.1f}",'before':f"{c[0]['value']:.0f}",'after':f"{c[-1]['value']:.0f}",'road/learned':f"{S['learned']['value']:.0f}",'road/frozen':f"{S['frozen']['value']:.0f}",'road/less':pc(S['less']['value']),'road/low':pc(S['less']['low']),'road/high':pc(S['less']['high'])}.items()]
# ---- engine and world
I=E['incidents'];v('weektime',f1(max(E['E1']['seconds'])));v('stops',E['stops']['taxi']+E['stops']['foot']);v('cases',E['cases']);v('duties',E['duties']);v('rules',E['rules']);v('botsize',f"{E['bot']['l']:.2f}\\,m long, {E['bot']['w']:.2f}\\,m wide");[v('inc/'+k,I[k]) for k in('weeks','contacts','critical','library','reports','ms')];n=max(1,I['contacts']);q=max(I['scenarios'].values(),key=lambda q:q['n']);v('inc/topname',q['name'][0].lower()+q['name'][1:]);v('inc/topn',q['n']);v('inc/human',pc(I['human']['yes']/n));[v('inc/'+k,pc(I['cause'].get(k,0)/n)) for k in('system','other','third','holder','operator','rest')]
v('world/hours',f"{W['hours']:.0f}");v('world/missions',W['missions']);v('world/stuck',W['stuck']);v('world/fetched',W['fetched']);v('world/over',len(W['overlaps']));v('world/top',f"{W['top']:.1f}");v('world/km',f"{W['km']:.0f}");v('world/step',f"{W['step']:.1f}")
[v('world/'+k,f"{W['ratio'][k]['median']:.2f}") for k in W['ratio']]
yes=lambda ok:'\\yes' if ok else '\\no'
both=W['overlaps']+W['solids'];deep=max([o['cm'] for o in both],default=0);v('world/solids',len(W['solids']));M=E['E4']
rows=[('E1','One week with 100 systems, fast mode','at most 10 s',f"{V['weektime']} s",max(E['E1']['seconds'])<=10),
('E2','Same seed twice','same check sum','same' if E['E2']['same'] else 'different',E['E2']['same']),
('E3',f"World mode, {V['world/hours']} h, 26 systems",'no overlap of bodies','none' if not both else f"{len(both)}, up to {deep} cm",not both),
('E4','Missions that end or have a written reason','all',f"{th(M['ended']+sum(M['reasons'].values())+M['running'])} of {th(M['all'])}",M['lost']==0),
('E5','Trip time, world against fast, median','within 10 \\%',', '.join(f"{k} {V['world/'+k]}" for k in('taxi','bot','humanoid')),all(abs(W['ratio'][k]['median']-1)<=.1 for k in W['ratio'])),
('E6','TanitBot: speed; on the carriageway outside crossings','6 km/h; never',f"{V['world/top']} km/h; {W['road']} times",W['top']<=6 and W['road']==0),
('R1','Stored cases that a release makes worse','none',str(L['R1']['worse']),L['R1']['worse']==0),
('R2',f"Fewer contacts on held-out cases after {L['weeks']} weeks",'at least 50 \\%',f"{pc(R['value'])} \\% ({pc(R['low'])} to {pc(R['high'])})",R['value']>=.5 and R['low']>0)]
if P:rows+=[('W1','Old roads, lanes, pavements, buildings, traffic places','0 differences',f"{P['W1']}",P['W1']==0),('W2','Mode off: old simulation','same to the last bit','same' if P['W2'] else 'different',P['W2']),('W3','Mode on: time for one step','at most 2 ms more',f"{P['W3']:.1f} ms",P['W3']<=2),('W4','Mode on: pictures per second in Little Germany','at most 15 \\% fewer',f"{P['W4']:.0f} \\% fewer",P['W4']<=15)]
write('tab-engine.tex','\n'.join(f"{a} & {b} & {c_} & {d} & {yes(ok)}\\\\" for a,b,c_,d,ok in rows)+'\n');v('kept',sum(r[4] for r in rows));v('limits',len(rows))
for k,x in(json.load(open(f'{out}/results/words.json',encoding='utf8')) if os.path.exists(f'{out}/results/words.json') else {}).items():v(k,x)
write('values.tex','% written by tools/ops-report.py\n'+''.join(f"\\expandafter\\def\\csname v:{k}\\endcsname{{{x}}}\n" for k,x in V.items()))
print(len(V),'values;',V['kept'],'of',V['limits'],'limits kept');print({k:cap(k) for k in C})
for r in rows:print(*r[:4],'kept' if r[4] else 'NOT KEPT',sep=' | ')
