"""Figures, tables and numbers of the report about the agent server. Reads only measured files.
   python tools/agent-report.py [notes folder with agents, learn, measure, memory .json] [report folder]"""
import json,os,sys
import numpy as np
import matplotlib;matplotlib.use('Agg')
import matplotlib.pyplot as plt
here=os.path.dirname(os.path.abspath(__file__));paths=[x for x in sys.argv[1:] if not x.startswith('--')];data=paths[0] if paths else here+'/../docs/notes-agent/data';out=paths[1] if len(paths)>1 else here+'/../docs/report-agent';fig=out+'/figures';os.makedirs(fig,exist_ok=True)
A,L,M,K=[json.load(open(f'{data}/{n}.json',encoding='utf8')) for n in('agents','learn','measure','memory')]
ink,mut,grid='#1F2A30','#5F6E75','#DDE3E6';blue,orange,green,yellow='#2A78D6','#EB6834','#1BAF7A','#EDA100'
plt.rcParams.update({'font.family':'Segoe UI','font.size':8.5,'axes.edgecolor':grid,'axes.labelcolor':ink,'xtick.color':mut,'ytick.color':ink,'text.color':ink,'axes.spines.top':False,'axes.spines.right':False,'axes.spines.left':False,'axes.grid':True,'axes.grid.axis':'x','grid.color':grid,'grid.linewidth':.6,'axes.axisbelow':True,'axes.titlesize':8.8,'axes.titleweight':'semibold','axes.titlelocation':'left','pdf.fonttype':42,'ytick.left':False})
V={};v=lambda k,x:V.__setitem__(k,str(x));th=lambda n:f'{round(n):,}'.replace(',','\\,');f1=lambda x:f'{x:.1f}';mean=lambda l:sum(l)/len(l)
def save(n):plt.savefig(f'{fig}/{n}.pdf',bbox_inches='tight',pad_inches=.02);plt.savefig(f'{out}/{n}.png',dpi=150,bbox_inches='tight',pad_inches=.02) if '--png' in sys.argv else None;plt.close()
# ---- the server
for k in('nominal','grid','twins','dev','held','devcalm','heldcalm'):v(k,M[k])
v('tools',len(M['tools']));v('deftokens',th(M['deftokens']));v('lines',th(M['lines']));v('sourcetokens',f"{M['kilotokens']/1000:.1f} million");v('start',f1(M['start']/1000))
DO={'find':'Search scenarios, places, models, guides, earlier runs','recall':'Lessons that fit a task','test_stack':'Drive a stack through the tests, compare two, vary one number','search_failures':'Look for the worst cases of one scenario','tune':'Search good numbers, confirm them on held-out cases','inspect':'One case or one result in detail','drive':'Free drives in towns, motorways, car parks','world':'Open a world and act step by step','train':'Reinforcement learning in the lab and in the halls','evaluate':'Success of a network or a built-in pilot','job':'Wait for, stop or continue long work','save':'Keep an own controller or scenario','export':'OpenSCENARIO, OpenDRIVE, CSV, JSON, MCAP','convert':'Real drive video to an automotive camera','look':'Pictures of a run','remember':'Add, test or retire a lesson'}
esc=lambda s:s.replace('_','\\_').replace('&','\\&').replace('%','\\%')
open(out+'/tab-tools.tex','w',encoding='utf8').write('\n'.join(f"\\texttt{{{esc(t['name'])}}} & {esc(DO[t['name']])} & {t['tokens']}\\\\" for t in M['tools'])+f"\n\\midrule all & & {th(M['deftokens'])}\\\\\n")
time=lambda ms:f'{ms} ms' if ms<1000 else f'{ms/1000:.1f} s'
NAME={'overview':'Overview','one guide':'One guide','one case, helpers cold':'One case, first call','one case':'One case','all scenarios, one case each':f"All {M['nominal']} scenarios, one case each",'the same again':'The same question again','one run in detail':'One run in detail','camera prediction':'What a camera pair can reach','all imagers':'The same for all 16 imagers','30 seconds in a town':'30 seconds of driving in a town'}
open(out+'/tab-calls.tex','w',encoding='utf8').write('\n'.join(f"{NAME[c['label']]} & {time(c['ms'])} & {c['tokens']}\\\\" for c in M['calls'])+'\n')
# ---- real agents
W={(r,w):[x for x in A[r]['rows'] if x['way']==w] for r in('round1','round2') for w in('tools','repository')}
for (r,w),l in W.items():
    if l:
        p=f'{r}/{w}/';v(p+'tokens',th(mean([x['tokens'] for x in l])));v(p+'k',f"{mean([x['tokens'] for x in l])/1000:.0f}\\,000");v(p+'calls',f"{mean([x['calls'] for x in l]):.0f}");v(p+'min',f1(mean([x['seconds'] for x in l])/60));v(p+'right',' and '.join(str(x['right']) for x in l) if len({x['right'] for x in l})>1 else f"{l[0]['right']} each");v(p+'score',f1(mean([x['score'] for x in l])))
v('tokenshare',f"{100*mean([x['tokens'] for x in W['round1','tools']])/mean([x['tokens'] for x in W['round1','repository']]):.0f}");[v(f'{r}/default',A[r]['default']) for r in('round1','round2')]
fg,ax=plt.subplots(1,3,figsize=(7.1,1.55),gridspec_kw={'wspace':.12});rows=[('Source code and shell',W['round1','repository'],orange),('Tools, round 1',W['round1','tools'],blue),('Tools, round 2',W['round2','tools'],green)]
for a,(key,title,q) in zip(ax,(('tokens','Tokens, thousand',1000),('calls','Calls of the agent program',1),('seconds','Minutes',60))):
    for i,(n,l,c) in enumerate(rows):
        m=mean([x[key] for x in l])/q;a.barh(i,m,height=.56,color=c);a.scatter([x[key]/q for x in l],[i]*len(l),s=13,color='white',edgecolor=ink,linewidth=.8,zorder=3);a.text(max([x[key] for x in l])/q+.045*max(x[key] for r in rows for x in r[1])/q,i,f'{m:.0f}' if key!='seconds' else f'{m:.1f}',va='center',fontsize=8)
    a.set_yticks(range(3),[r[0] for r in rows] if a is ax[0] else ['']*3);a.invert_yaxis();a.set_title(title);a.set_xlim(0,1.22*max(x[key] for r in rows for x in r[1])/q)
save('fig-agents')
# ---- tuning with and without a lesson
NM={'cold 4':'No memory, 4 candidates','warm 4':'With the lesson, 4 candidates','cold 6':'No memory, 6 candidates','warm 6':'With the lesson, 6 candidates','wrong lesson 6':'With a wrong lesson, 6 candidates','cold 18':'No memory, 18 candidates'};CO={'c':blue,'w':green}
fg,ax=plt.subplots(1,2,figsize=(7.1,2.05),gridspec_kw={'wspace':.08,'width_ratios':[1.25,1]});names=[n for n in NM if any(r['name']==n for r in L['rows'])]
for i,n in enumerate(names):
    l=[r for r in L['rows'] if r['name']==n];c=yellow if n.startswith('wrong') else CO[n[0]];s=[r['score'] for r in l];ax[0].plot([min(s),max(s)],[i,i],color=c,lw=2.2,alpha=.45);ax[0].scatter(s,[i]*len(s),s=22,color=c,edgecolor='white',linewidth=.7,zorder=3);ax[0].plot([mean(s)]*2,[i-.27,i+.27],color=ink,lw=1.6);m=mean([r['cost'] for r in l]);ax[1].barh(i,m,height=.56,color=c);ax[1].text(m*1.02+8,i,f'{m:.0f}',va='center',fontsize=8);k='learn/'+n.replace(' ','');v(k+'/score',f1(mean(s)));v(k+'/low',f1(min(s)));v(k+'/cost',th(m))
ax[0].axvline(L['before'],color=mut,lw=1,ls=(0,(4,3)));ax[0].text(L['before']+.7,len(names)-.75,'before tuning',fontsize=7.5,color=mut,bbox=dict(fc='white',ec='none',pad=1));ax[0].set_yticks(range(len(names)),[NM[n] for n in names]);ax[1].set_yticks(range(len(names)),['']*len(names))
for a in ax:a.invert_yaxis()
ax[0].set_title('Score on held-out cases, five starts each');ax[1].set_title('Cost, full runs');ax[1].set_xlim(0,1.15*max(r['cost'] for r in L['rows']));save('fig-learn')
v('learn/before',f1(L['before']));c=L['lesson']['check'];v('learn/gain',f1(100*c['gain']));v('learn/gainlow',f1(100*c['low']));v('learn/gainhigh',f1(100*c['high']));v('learn/n',c['n'])
# ---- lessons handed over between agents
q=K['learner'];[v('mem/'+k,q[k] if not isinstance(q[k],float) else f1(q[k])) for k in q if isinstance(q[k],(int,float))]
for key,flag in(('with',True),('without',False)):
    l=[r for r in K['rows'] if r['memory']==flag]
    for k in('dev','held','tokens','simulator','seconds'):x=mean([r[k] for r in l]);v(f'mem/{key}/{k}',th(x) if k=='tokens' else f1(x/60) if k=='seconds' else f1(x))
for n,k in(('fixed','aeb+elk'),('assist','assist')):
    for q in('dev','held'):v(f'mem/{n}/{q}',f1(K['base'][k][q]))
line=lambda n,r:f"{n} & {f1(r['dev'])} & {f1(r['held'])}"+(f" & {th(r['tokens'])} & {r['simulator']} & {f1(r['seconds']/60)}" if 'tokens' in r else ' & & & ')+'\\\\'
open(out+'/tab-memory.tex','w',encoding='utf8').write('\n'.join([line(r'Built in, \texttt{aeb+elk}',K['base']['aeb+elk']),line(r'Built in, \texttt{assist}',K['base']['assist']),r'\midrule',*[line(r['name'],r) for r in K['rows']]])+'\n')
import matplotlib.lines as ml
fg,ax=plt.subplots(figsize=(7.1,2.1));ax.grid(True,axis='y');ax.grid(False,axis='x');end=max(r['curve'][-1][0] for r in K['rows'])*1.06;seen={True:0,False:0};styles=('-',(0,(5,2)))
for r in K['rows']:
    c=green if r['memory'] else blue;x=[p[0] for p in r['curve']]+[end];y=[p[1] for p in r['curve']];ax.step(x,y+[y[-1]],where='post',color=c,lw=2,ls=styles[seen[r['memory']]]);ax.scatter(x[:-1],y,s=16,color=c,edgecolor='white',linewidth=.7,zorder=3);seen[r['memory']]+=1
for q in('aeb+elk','assist'):ax.axhline(K['base'][q]['dev'],color=mut,lw=.9,ls=(0,(2,3)));ax.text(end*1.005,K['base'][q]['dev'],'built in, '+q,fontsize=7.5,color=mut,va='center')
ax.legend([ml.Line2D([],[],color=c,lw=2,ls=l) for c in(green,blue) for l in styles],[r['name'] for r in K['rows']],loc='lower right',frameon=False,fontsize=7.5,ncol=2);ax.set_xlim(0,end);ax.set_xlabel('minutes since the first call');ax.set_title('Best score so far on all development cases');save('fig-memory')
sec=[r['seconds']/60 for r in K['rows']];v('mem/fastest',round(min(sec)));v('mem/slowest',round(max(sec)));v('checks',open(here+'/../tests/agent.test.mjs',encoding='utf8').read().count("\ntest('"))
h=[r['held'] for r in K['rows']];v('summary',f"Agents with the tools solved their tasks with {V['tokenshare']}\\,\\% of the tokens that agents with the source code needed, but each missed one of six questions. Four agents that did not know the simulator improved a driving stack within {V['mem/fastest']} to {V['mem/slowest']} minutes, from {V['mem/fixed/held']} to between {f1(min(h))} and {f1(max(h))} points on held-out cases. The lessons of an earlier agent made this cheaper, but not better: one agent took over a hidden weakness together with a lesson. Two of our six limits were missed; the report says why.")
G=json.load(open(f'{data}/stats.json',encoding='utf8'))['rows'];v('stats/firstone',f1(G[0]['first']));v('stats/firstworst',f1(max(r['first'] for r in G)));v('stats/nowworst',f1(max(r['now'] for r in G)));v('stats/tries',th(2000))
g=K['learner']['group'];v('mem/grouplow',f1(g['low']));v('mem/grouphigh',f1(g['high']))
q=K['learner']['allheld'];v('mem/alllow',f1(abs(q['low'])));v('mem/allhigh',f1(abs(q['high'])))
f=[r['against']['aeb+elk'] for r in K['rows']];v('mem/gainfrom',f1(min(x['gain'] for x in f)));v('mem/gainto',f1(max(x['gain'] for x in f)));v('mem/lowfrom',f1(min(x['low'] for x in f)));v('mem/lowto',f1(max(x['low'] for x in f)))
open(out+'/tab-halls.tex','w',encoding='utf8').write('\n'.join(f"{esc(r['hall'])} & {esc(r['judged'])} & {r['minutes']:g} & {r['msteps']:g} & {r['short']} & {r['shipped']}\\\\" for r in json.load(open(data+'/halls.json',encoding='utf8'))['rows'])+'\n')
cost=lambda n:mean([r['cost'] for r in L['rows'] if r['name']==n]);v('learn/widecost',f"{100*(cost('cold 18')/cost('cold 6')-1):.0f}");v('maxanswer',th(M['answers']['max']));v('medianswer',th(M['answers']['median']));v('answers',M['answers']['calls'])
open(out+'/values.tex','w',encoding='utf8').write('% written by tools/agent-report.py\n'+''.join(f'\\expandafter\\def\\csname v:{k}\\endcsname{{{x}}}\n' for k,x in V.items()));print(len(V),'numbers')
