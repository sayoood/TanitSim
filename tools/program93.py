"""Six-minute edition. Preserve all earlier trial footage at its original simulation speed."""
from program89 import show as previous, chapters as original
insert=[
('wiring',0,10,'desk','Build a run graph','Connect ego motion and nearby vehicles. Inspect the inputs to a following-gap calculation.'),
('telemetry',0,8,'band','Watch each sample arrive','The graph updates on physics ticks. Save the wiring and export the trace for comparison.'),
('choose',0,6,'desk','Tanit Garage','Choose a bay and driver on three connected levels. Start a recording from the first tick.'),
('reverse',0,12,'band','Reverse into a 60° bay','The built-in parking pilot follows a planned path. The graph tracks position, heading and clearance.'),
('up',0,8,'wide','Climb one level','The ramp changes the vehicle pitch and the view from each camera.'),
('parallel',0,10,'wide','Park between vehicles','Two opposing steering arcs bring the Q4 parallel to the kerb.'),
('pillar',0,6,'wide','Measure the margin','The closest gap to the pillar is 25 cm in this parking pilot run.')
]
show=previous[:33]+insert+previous[33:]
chapters={i:n for i,n in original.items() if i<33}
chapters.update({33:'Run graph',35:'Tanit Garage',40:'Repeat a drive'})
def chapter(i):
 return max(j for j in chapters if j<=i)
def offset(i):
 return sum(r[2] for r in show[:i])
if __name__=='__main__':
 for i,name in chapters.items():print(i,offset(i),name)
 print('Duration',offset(len(show)))
