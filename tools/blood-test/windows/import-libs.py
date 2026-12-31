# Import libraries from the DLLs of this Windows: names of the exported functions only
import struct,subprocess,os
def exports(p):
    b=open(p,'rb').read();e=struct.unpack_from('<I',b,60)[0];n=struct.unpack_from('<H',b,e+6)[0];o=struct.unpack_from('<H',b,e+20)[0];d=struct.unpack_from('<I',b,e+24+112)[0]
    S=[struct.unpack_from('<IIII',b,e+24+o+i*40+8) for i in range(n)];off=lambda r:next(r-v+q for s,v,z,q in S if v<=r<v+max(s,z))
    x=off(d);k=struct.unpack_from('<I',b,x+24)[0];a=off(struct.unpack_from('<I',b,x+32)[0]);L=[]
    for i in range(k):s=off(struct.unpack_from('<I',b,a+4*i)[0]);L.append(b[s:b.index(b'\0',s)].decode())
    return L
Z=os.environ['Z'];D='C:/Windows/System32/'
for lib,dll in {'kernel32':'kernel32.dll','synchronization':'kernelbase.dll','bcrypt':'bcrypt.dll','ws2_32':'ws2_32.dll','ucrt':'ucrtbase.dll','vcruntime':'vcruntime140.dll'}.items():
    E=[x for x in exports(D+dll) if not x.startswith('?')]
    if lib=='synchronization':E=[x for x in E if x.startswith('Wa') and 'Address' in x or x.startswith('WakeBy')]
    open(lib+'.def','w').write('LIBRARY '+dll+'\nEXPORTS\n'+'\n'.join(E)+'\n');r=subprocess.run([Z,'lld-link','-lib','-def:'+lib+'.def','-machine:x64','-out:'+lib+'.lib'],capture_output=True,text=True);print(lib,len(E),r.returncode,r.stderr[:200])
