# Compares the points of geoq.mjs with the esmini road manager library (esminiRMLib.dll, MPL-2.0, not part of the project).
# Usage: python -I geocmp.py <esmini bin dir> in.xodr queries.json result.json
import sys,json,ctypes,os,math,collections
bd,xodr,qf,outf=sys.argv[1:5]
os.add_dll_directory(bd)
lib=ctypes.CDLL(os.path.join(bd,'esminiRMLib.dll'))
lib.RM_Init.argtypes=[ctypes.c_char_p];lib.RM_Init.restype=ctypes.c_int
lib.RM_GetRoadIdFromString.argtypes=[ctypes.c_char_p];lib.RM_GetRoadIdFromString.restype=ctypes.c_uint
lib.RM_CreatePosition.restype=ctypes.c_int
lib.RM_SetRoadPosition.argtypes=[ctypes.c_int,ctypes.c_uint,ctypes.c_double,ctypes.c_double,ctypes.c_bool]
lib.RM_GetNumberOfRoads.restype=ctypes.c_int
lib.RM_GetRoadLength.argtypes=[ctypes.c_uint];lib.RM_GetRoadLength.restype=ctypes.c_double
if lib.RM_Init(xodr.encode())<0:
    open(outf,'w').write(json.dumps({'file':os.path.basename(xodr),'error':'esmini cannot load the file'}));os._exit(0)
h=lib.RM_CreatePosition()
buf=(ctypes.c_double*40)()
per=collections.defaultdict(float);kind=collections.defaultdict(lambda:[0,0.0]);n=0;worst=0;wq=None
for q in json.load(open(qf))['q']:
    rid=lib.RM_GetRoadIdFromString(q['road'].encode())
    L=lib.RM_GetRoadLength(rid)
    if lib.RM_SetRoadPosition(h,rid,min(q['s'],L),q['t'],False)<0:continue
    lib.RM_GetPositionData(h,buf)
    e=math.hypot(buf[0]-q['x'],buf[1]-q['y']);n+=1
    per[q['road']]=max(per[q['road']],e);k=kind[q['kind']];k[0]+=1;k[1]=max(k[1],e)
    if e>worst:worst=e;wq={x:q[x] for x in('kind','road','s','t')}
res={'file':os.path.basename(xodr),'roadsEsmini':lib.RM_GetNumberOfRoads(),'samples':n,'worst_mm':round(worst*1000,3),'at':wq,
     'roads_over_25mm':sum(1 for v in per.values() if v>0.025),'roads_over_1mm':sum(1 for v in per.values() if v>0.001),'roads':len(per),
     'by_kind':{k:{'n':v[0],'worst_mm':round(v[1]*1000,3)} for k,v in kind.items()}}
open(outf,'w').write(json.dumps(res))
sys.stdout.flush();os._exit(0)
