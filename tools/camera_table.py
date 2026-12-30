"""The table of the virtual cameras for the paper, from the measured quality files only.
python tools/camera_table.py <quality.json village> <quality.json city> <old tab-cameras.tex: caption and frame stay> <new tab-cameras.tex>
Groups are weighted: road users for "found", pictures for all other values. Prints the numbers for the text."""
import sys, json
v,c,old,new=sys.argv[1:]; Q=[json.load(open(f,encoding='utf8')) for f in (v,c)]
def pool(q,S,C,k):
    w='road_users' if k in ('found','false_alarms','fit') else 'pictures'; x=[(q['scenarios'][s][a].get(k),q['scenarios'][s][a][w]) for s in S for a in C if s in q['scenarios'] and a in q['scenarios'][s]]; x=[(a,b) for a,b in x if a is not None and b]; return sum(a*b for a,b in x)/sum(b for _,b in x) if x else None
p=lambda v: '--' if v is None else f'{100*v:.0f}'; f=lambda v,n: '--' if v is None else f'{v:.{n}f}'
def row(name,S,C): return name+' & '+' & '.join(' & '.join((p(pool(q,S,C,'support')),p(pool(q,S,C,'found')),f(pool(q,S,C,'cameras'),1),f(pool(q,S,C,'steady'),1) if S==['original'] else '--',f(pool(q,S,C,'sharp'),2))) for q in Q)+r'\\'
ROWS=[(r'Front, $60^\circ$',['original'],['front_main']),(r'Front, $28^\circ$',['original'],['front_tele']),(r'Front, $120^\circ$',['original'],['front_wide']),(r'Sides, $\pm55^\circ$',['original'],['left_front','right_front']),(r'Backwards, $\pm140^\circ$',['original'],['left_back','right_back']),('Rear',['original'],['rear'])]+[(n,s,['front_main']) for n,s in ((r'Shifted by 1\,m',['shift_1m']),('Low sun',['sun_low']),('Evening',['evening']),('Night',['night']),('Rain',['rain']),('Snow',['snow']),('Autumn',['autumn']),('Random changes',['varied_1','varied_2','varied_3','varied_4']))]
T={r[0]:row(*r) for r in ROWS}; T['Real film']='Real film & '+' & '.join(f"100 & {p(q['film']['found'])} & -- & {f(q['film']['steady'],1)} & 1.00" for q in Q)+r'\\'; out=[]; used=set()
for l in open(old,encoding='utf8').read().split('\n'):
    k=l.split(' & ')[0]
    if k in T: used.add(k); l=T[k]+(r'\midrule' if l.endswith(r'\midrule') else '')
    out.append(l)
assert used==set(T),set(T)-used; open(new,'w',encoding='utf8',newline='\n').write('\n'.join(out))
ALL=['shift_1m','night','rain','snow','evening','autumn','sun_low','varied_1','varied_2','varied_3','varied_4']; tot={}
for n,q in zip(('village','city'),Q):
    r=[(round(q['scenarios'][s]['front_main']['found'],3),s) for s in ALL]; print(n,'verdicts',q['verdicts'],'main',{k:pool(q,['original'],['front_main'],k) for k in ('found','sharp','cameras')},'changed',min(r),max(r))
    for k,x in q['verdicts'].items(): tot[k]=tot.get(k,0)+x
print('together',tot,sum(tot.values()))
