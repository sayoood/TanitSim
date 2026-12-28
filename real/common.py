"""Paths and helpers of the real-drive pipeline. Working data stays outside the project (REAL_WORK), only results are copied to public/real."""
import os, json, math, numpy as np
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace('\\','/')+'/'; PUBLIC=os.environ.get('TANI_REAL',ROOT+'public/real').replace('\\','/').rstrip('/')+'/'; WORK=os.environ.get('REAL_WORK',ROOT+'work/real').replace('\\','/')+'/'
CLIPS={'city':dict(start=74,length=46,step=3),'village':dict(start=80,length=38,step=3)}
W,H=1920,1080
def times(c): return np.loadtxt(WORK+c+'/times.txt')
def keys(c):
    """numbers (from 1) of the pictures used for the reconstruction: ten per second"""
    return list(range(1,len(times(c))+1,CLIPS[c]['step']))
def frame(c,i): return f'{WORK}{c}/f/{i:05d}.jpg'
# tracks that the detector took for people but that belong to the street: signs, posters, bushes, a parked scooter
FIXED={'city':[58,63,76,81,96],'village':[26,48]}
# ---- review by eye (contact sheet of every road user): what is parked, what is no road user at all, what is the same vehicle under two numbers, and which
# vehicle type it is (length, width, height of the type as sold). skip: too short or mixed up, only left out of the still world. The programs measure the rest.
# ghosts: parked vehicles that were never there (parts of other cars, read at a wrong distance; checked against the pictures taken when the car passed the place); nomodel: a second reading of a parked car, it keeps its points but gets no model. 21 of the village was a balcony
# cars: which scanned model of the garage (src/cars-catalog.js, None = by size) comes closest to a filmed vehicle, and its paint (linear red, green, blue as in the garage: white .75, silver .4, black .013).
# Read by eye in the film: a median of the pixels took glass, blur, lamps and the grey sky in the bonnet for paint, so black cars became light blue and white ones brown
REVIEW={'village':dict(frost=True, # all plants stood in white frost on that day: in autumn and summer they carry leaves (houses.py)
    cars={1:(None,(.70,.71,.72)),2:('fabia',(.66,.67,.68)),3:('astra',(.013,.013,.015)),4:('f150',(.020,.023,.029)),5:('fabia',(.028,.031,.038)),6:(None,(.03,.27,.25)),7:('fabia',(.050,.055,.065)),8:('fiat500',(.014,.014,.016)),
        11:('sprinter',(.72,.73,.74)),14:('fabia',(.74,.75,.75)),20:('bmw3',(.74,.75,.75)),24:(None,(.52,.075,.03)),29:('fabia',(.40,.41,.41)),32:('rs6',(.035,.037,.043)),35:('sprinter',(.74,.75,.74)),36:('astra',(.055,.058,.060)),37:('model3',(.76,.77,.77)),
        38:('sprinter',(.74,.75,.75)),39:('rs6',(.045,.048,.055)),42:('astra',(.013,.013,.015)),43:('fabia',(.27,.014,.013)),45:('fabia',(.013,.013,.015))},
    nomodel=[46],   # the red car of 43 once more
    walled=[20,36],   # half behind a wall and mixed with its points: no new paint, it would colour the wall
    soft=[5,6,24],   # oncoming vehicles whose points stayed blurred: outside the exact replay their models show within 60 m
    ghosts=[12,13,15,17,21],
    parked=[8,11,12,13,14,15,17,20,21,29,35,36,37,38,42,43,46],
    none=[9,10,19,22,25,27,28,30,31,44],
    same={34:39,47:45,17:14},
    # its wheels cannot be seen: [x, y, heading, metres above the ground map], from its rear edge, lamp, roof fin and tyre read in five pictures (205 to 217; they meet within 1.3 px)
    stands={14:(111.16,51.87,3.006,1.62),
        # from their wheel hubs (hubs.json), read in two to four pictures, .1 to 2.5 px; three had stood the wrong way round. 43: badge, fog lamp, plate and one hub; 38: its badge, the rest is hidden
        8:(189.68,60.62,.171,-.13),11:(85.38,22.27,-1.331,.12),20:(17.84,27.43,2.45,.15),35:(-122.46,-30.87,-2.69,.02),37:(-105.84,-17.157,.339,.03),42:(-124.94,-28.105,-2.642,-.03),43:(-122.98,-49.64,2.019,-.14),38:(-124.7,-17.2,-.75,0.)},
    kind={6:'truck',24:'truck',11:'van',35:'van'},
    size={1:(7.6,2.50,3.45),2:(4.53,1.83,1.66),14:(4.65,1.88,1.66),3:(4.42,1.81,1.51),4:(5.40,1.95,1.92),5:(4.55,1.84,1.68),6:(8.2,2.50,3.35),7:(4.40,1.82,1.62),24:(8.6,2.50,3.40),32:(4.71,1.85,1.41),39:(4.69,1.83,1.47),45:(3.97,1.68,1.46),11:(4.90,1.90,1.97),8:(2.70,1.56,1.54),35:(4.40,1.85,1.84),
          20:(4.25,1.74,1.53),37:(4.75,1.92,1.62),38:(5.99,2.04,2.60),42:(3.95,1.74,1.42),43:(4.44,1.84,1.71)}),
 'city':dict(
    soft=[2,7,10,11,16,104],
    cars={1:('astra',(.20,.20,.195)),2:('astra',(.022,.026,.028)),7:('fabia',(.022,.028,.038)),10:('fabia',(.014,.030,.070)),11:('fabia',(.030,.034,.035)),13:('fabia',(.75,.76,.76)),16:('bmw3',(.018,.030,.055)),21:('bmw3',(.013,.015,.020)),23:('fabia',(.015,.016,.020)),
        34:('fabia',(.74,.74,.74)),38:('astra',(.74,.74,.74)),41:('fabia',(.11,.008,.012)),42:('fabia',(.26,.28,.31)),49:('sprinter',(.75,.76,.76)),70:('sprinter',(.70,.71,.65)),71:('fabia',(.013,.015,.019)),73:('rs6',(.27,.014,.018)),77:('rs6',(.013,.018,.028)),
        78:('astra',(.42,.42,.41)),80:('astra',(.10,.31,.04)),84:('fabia',(.045,.060,.080)),88:('bmw3',(.32,.32,.33)),97:('fiat500',(.50,.52,.52)),104:('sprinter',(.013,.014,.018)),115:('rs6',(.013,.017,.025)),126:('fabia',(.75,.76,.76))},
    # the end of a way that was measured from boxes cut by the picture edge: [seconds, x, y, heading] from its wheels on the ground (ends.py); after: from here only its unfilmed flank is in the picture
    ends={1:dict(after=39.35,way=[[38.5,57.23,69.77,.263],[38.8,57.33,70.06,.20],[39.1,57.39,70.34,.14],[39.4,57.41,70.61,.09],[39.7,57.40,70.90,.05],[40.0,57.38,71.17,.02],[41.0,57.36,72.0,-.03],[42.5,57.31,72.8,-.06],[44.0,57.29,73.1,-.065],[60.0,57.29,73.1,-.065]])},
    hidden={97:99.,70:16.}, box={70:(.35,.25,.6)},
    nose={13:-1.3,21:.38,70:1.65,71:-1.37,73:-1.27,77:-1.42,78:-1.34,80:-1.35,84:-1.38,97:1.78,115:-1.42,126:-1.34},   # parked cars that parkfit.py places anew, and where the nose points (radians, seen in the pictures)   # box: how much larger than its box it is cut out (length, width, height); hidden: a part of it stood behind another car in the whole film: outside the replay a model from nearer than this (metres)
    parked=[13,21,23,70,71,73,77,78,80,84,97,115,126, 87,89,90,93],  # the last four: people who wait at the left bus stop
    # far parked cars and the group at the right bus stop (their tracks change places): they stand still, so they are simply part of the street
    none=[8,20,22,29,33,40,51,54,62,65,66,82,85,86,103,106,107,117, 3,12,14,17,18,19,27,28,30,31,92,98,101,111,116,118,119,121,124,128,130, 99,100,102,105,108,109,120],
    skip=[6,26,32,37,44,47,48,52,53,56,72,83,94],
    switch={77:(1312,115)},   # from this picture on the tracker gave the number of a car to the one behind it
    same={4:10,25:15,50:35,64:35,67:35,74:90,79:89},
    kind={35:'bike',15:'bike',24:'bike',49:'van',104:'van',70:'van',12:'van'},
    size={1:(4.32,1.80,1.43),7:(4.48,1.85,1.61),16:(4.77,1.85,1.38),104:(5.14,1.93,1.91),71:(4.58,1.85,1.64),80:(4.06,1.78,1.44),78:(4.20,1.71,1.50),73:(4.94,1.89,1.46),84:(4.65,1.88,1.62),77:(4.95,1.87,1.45),115:(4.64,1.80,1.46),126:(4.0,1.73,1.46),97:(3.47,1.62,1.47),70:(4.96,1.92,1.90),13:(4.65,1.88,1.62),12:(4.89,1.90,1.97),35:(1.78,.62,1.72),15:(1.78,.62,1.78),24:(1.78,.62,1.78)})}
def label(c,k):
    """outline picture of one frame after the review: 0 = still world, else the number of the road user"""
    import cv2
    a=cv2.imread(f'{WORK}{c}/um/{int(k):05d}.png',-1); r=REVIEW[c]; t=np.arange(int(max(a.max(),1))+1,dtype=a.dtype)
    for q in r['none']+FIXED[c]:
        if q<len(t): t[q]=0
    for q,p in r['same'].items():
        if q<len(t): t[q]=p
    for q,(first,p) in r.get('switch',{}).items():
        if q<len(t) and int(k)>=first: t[q]=p
    return t[a]
def opening(eye,G):
    """how far each gate is open for an eye, 0 to 1 (same rule in src/real-order.js). A gate stands at the entrance of a street that the film never entered: closed on the
    filmed way, open inside. G: one row per gate (x, y, direction x, y, from, to)"""
    import torch
    f=lambda a,b,x: (lambda t: t*t*(3-2*t))(((x-a)/(b-a)).clamp(0,1)); d=eye[:2]-G[:,:2]; s=(d*G[:,2:4]).sum(1); l=(d[:,0]*G[:,3]-d[:,1]*G[:,2]).abs(); w=8+.3*s.clamp(min=0); return f(G[:,4],G[:,5],s)*(1-f(w,w+3,l))
def zones(eye,zone,G):
    """zone k > 0: the point shows only while gate k is open; zone -k: only while it is closed; 0: always"""
    import torch
    if zone is None or G is None or not len(G): return 1.
    o=torch.cat([torch.ones(1,device=eye.device),opening(eye,G.to(eye.device).float())]); z=zone.to(eye.device).long(); k=o[z.abs()]; return torch.where(z<0,1-k,k)
def groundfile(c):
    """the ground of the page: larger than the measured one when new streets go beyond it (land.py)"""
    f=WORK+c+'/ground-wide.npz'; return f if os.path.exists(f) else WORK+c+'/ground.npz'
def evenfile(c):
    """the ground for everything that is modelled: new streets have the shape of a road (evenroad.py). What belongs to the film stands on groundfile()"""
    f=WORK+c+'/ground-even.npz'; return f if os.path.exists(f) else groundfile(c)
def pageground(c):
    """with the heights of the modelled surroundings (bodyground.py), where there are any"""
    f=WORK+c+'/ground-bodies.npz'; return f if os.path.exists(f) else groundfile(c)
def rawfile(c):
    """solid surface of the street: from the measured distances of all pictures (solid.py), else from the finished world (shell.py)"""
    f=WORK+c+'/solid.npz'; return f if os.path.exists(f) else WORK+c+'/shell-raw.npz'
def limit(X,V,L):
    """0 to 1: how much of a point is drawn from this camera, after its limits (dir, cone, near; written by growgl.py, same rule in src/real-splats.js).
    cone: widest angle between the direction to the camera and dir; near: smallest distance. Points without limits: cone above 3.1, near 0."""
    import torch
    if L is None: return 1.
    eye=-V[:3,:3].T@V[:3,3]; e=eye-X.detach(); d=e.norm(dim=1); a=torch.acos(((e/d[:,None].clamp(min=1e-6))*L['dir']).sum(1).clamp(-1,1)); f=lambda a,b,x: (lambda t: t*t*(3-2*t))(((x-a)/(b-a)).clamp(0,1)); q=.0698; return (1-f(L['cone']-q,L['cone']+q,a)*(L['cone']<3.1))*torch.where(L['near']>0,torch.where(L['near']>30,f(.985,1.,d/L['near'].clamp(min=1e-3)),torch.where(L['near']>8,f(.96,1.03,d/L['near'].clamp(min=1e-3)),f(.85,1.1,d/L['near'].clamp(min=1e-3)))),torch.ones_like(d))*zones(eye,L.get('zone'),L.get('gates'))
def front(X,V,K,w,h):
    """1 for points that the page draws in this view, 0 for the others (same rule as in src/real-splats.js). Without it a point beside the lens, a few centimetres
    in front of its plane, is smeared over the whole picture: the drawing library treats every point as if it were small and near the middle."""
    p=X.detach()@V[:3,:3].T+V[:3,3]; z=p[:,2]; d=z.clamp(min=.12); return ((z>.12)&((p[:,0]/d*K[0,0]+K[0,2]-w/2).abs()<1.35*w/2)&((p[:,1]/d*K[1,1]+K[1,2]-h/2).abs()<1.35*h/2)).float()
VW,VH,VF=1248,704,850.  # size and focal length of the painted views beyond the film
def imagined(v,g):
    """camera of a painted view (entry of views.json) on the measured ground g: axes right, down, forward as rows, and its place; same rule as in grow.py"""
    import cv2
    a,p=math.radians(v['yaw']),math.radians(v.get('pitch',-4)); f=np.array([math.cos(a)*math.cos(p),math.sin(a)*math.cos(p),math.sin(p)]); r=np.array([math.sin(a),-math.cos(a),0]); H_=g['height']; st=float(g['step'])
    def gz(x,y): i=np.clip((x-g['x0'])/st,0,H_.shape[1]-1.001); j=np.clip((y-g['y0'])/st,0,H_.shape[0]-1.001); return float(cv2.remap(H_.astype(np.float32),np.float32([[i]]),np.float32([[j]]),cv2.INTER_LINEAR)[0,0])
    return np.stack([r,np.cross(f,r),f]),np.array([v['x'],v['y'],v['z'] if v.get('z') is not None else gz(v['x'],v['y'])+v.get('up',float(g['camera']))])
def spread(vs,k):
    """k painted views, as far from each other as possible in place and direction"""
    q=np.array([[v['x'],v['y'],14*math.cos(math.radians(v['yaw'])),14*math.sin(math.radians(v['yaw']))] for v in vs]); o=[0]; d=np.linalg.norm(q-q[0],axis=1)
    while len(o)<min(k,len(vs)): i=int(d.argmax()); o.append(i); d=np.minimum(d,np.linalg.norm(q-q[i],axis=1))
    return [vs[i] for i in sorted(o)]
