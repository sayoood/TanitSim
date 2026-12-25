"""Business edition with stereo garage and route pilot captures and a paired camera review."""
from program93 import show as prior, chapters as old
extras=[
 ('@Tanit-Garage-100',0,10,'desk','Find the charging bay','The parking pilot uses the selected bay and measures the gap to nearby vehicles.'),
 ('@Tanit-Hill-Start-102',0,12,'desk','Start uphill','The pilot balances gravity and traction on the ramp. Follow the measured speed against the 9 km/h target.'),
 ('@Tanit-Hill-Start-102',22,12,'desk','Stop on the landing','The pilot slows the Q4 on the descent to P2. The graph shows the speed at each sample.'),
 ('@TanitRL-Ramp',1.8,18,'desk','Replay a learned policy','TanitRL Gym replays the saved speed control actions and return. This earlier test used a ramp without gravity.'),
 ('orchard',0,10,'wide','Take the third exit','The route pilot follows Orchard Circle toward Mill Road.'),
 ('orchard',10,10,'wide','Continue after dark','At the same point on the route, switch to headlamps and window light.'),
 ('review',0,12,'band','Change the scenery at a fixed pose','At the exit, REFe’s two predicted endpoints differ by 3.16 m. Both runs use native FP32.'),
 ('review',12,12,'band','Compare the paths at night','The dashed line shows the route pilot’s drive. REFe evaluated the saved images offline.')
]
show=prior[:40]+extras+prior[40:]
chapters={i:n for i,n in old.items() if i<40}
chapters.update({40:'Ramps and parking',43:'TanitRL Gym',44:'Orchard Circle',46:'REFe comparison',48:'Repeat a drive'})
def chapter(i):
 return max(j for j in chapters if j<=i)
def offset(i):
 return sum(r[2] for r in show[:i])
if __name__=='__main__':
 for i,name in chapters.items():print(i,offset(i),name)
 print('Duration',offset(len(show)))
