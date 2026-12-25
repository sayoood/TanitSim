"""Plot measured speed, brake effort, cyclic visibility and clearance on the recorded clock."""
import csv
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import StrMethodFormatter

out = Path(__file__).resolve().parents[1] / 'evidence'
with (out / 'REFe-canal-calibrated-visibility.visibility.csv').open() as source:
    data = list(csv.DictReader(source))
def trace(key):
    return tuple(zip(*[(float(r['s']), float(r[key])) for r in data if r.get(key)]))

plt.rcParams.update({'font.family': 'Segoe UI', 'text.color': '#172b39',
                     'font.size': 11, 'axes.spines.top': False, 'axes.spines.bottom': False,
                     'axes.spines.left': False, 'axes.spines.right': False, 'axes.facecolor': '#f6f8fa',
                     'xtick.color':'#3e5b69','ytick.color':'#3e5b69'})
fig,axes=plt.subplots(4,1,figsize=(12,8),sharex=True)
fig.subplots_adjust(top=.813,left=.172,right=.965,hspace=.22,bottom=.118)
fig.text(.038,.939,'Canal Passage     /     Cyclist emergence',fontsize=20,weight='bold')
fig.text(.039,.89,'REFe C1    •    Native FP32    •    Four calibrated cameras at 10 Hz    •    Simulated clock, 0.073× real time',fontsize=12)
for ax,key,label,color,limit,ticks in zip(axes,['pixels','requestedBrake','mps','gap_m'],
        ['Cyclist pixels\nFront camera','Brake request\n0 to 1','Ego speed\nm/s','Cyclist gap\nMetres'],
        ['#2563aa','#cd5338','#087e75','#7150a2'],[9800,1.08,10.6,35],[[0,4000,8000],[0,.5,1],[0,5,10],[0,15,30]]):
    x,y=trace(key)
    ax.set_xlim(0,12)
    ax.set_ylim(0,limit)
    ax.set_yticks(ticks)
    ax.grid(axis='y',color='#dfe6ea',linewidth=.75)
    ax.tick_params(length=0,pad=8)
    ax.text(-.16,.5,label,transform=ax.transAxes,va='center',fontsize=11.5,fontweight='semibold')
    ax.fill_between(x,y,0,alpha=.11,color=color,step='post' if key=='requestedBrake' else None)
    ax.plot(x,y,color=color,lw=2.2,drawstyle='steps-post' if key=='requestedBrake' else 'default')
    for t,col in [(3.2,'#2563aa'),(5.1,'#cd5338')]:
        ax.axvline(t,color=col,alpha=.76,lw=1,ls=(0,(3,3)))
axes[0].yaxis.set_major_formatter(StrMethodFormatter('{x:,.0f}'))
axes[0].text(3.13,11100,'First 14 pixels   3.2 s',ha='right',color='#2563aa',weight='bold')
axes[0].text(5.17,11100,'First request above 5%   5.1 s',color='#b7442e',weight='bold')
axes[3].set_xticks(range(13))
axes[3].text(8.95,9,'4.65 m',color='#7150a2',weight='bold',ha='center')
axes[3].scatter([8.95],[4.65],s=28,c='#7150a2',zorder=6)
fig.text(.963,.046,'Simulation time (s)',ha='right')
fig.text(.04,.04,'Gap uses oriented vehicle and cyclist boxes. The timing alone cannot establish what triggered braking.',fontsize=10,color='#456173')
fig.savefig(out/'canal-visibility.png',dpi=150)

