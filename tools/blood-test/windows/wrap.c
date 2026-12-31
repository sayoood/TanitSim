// Passes a call on to a tool inside zig.exe and logs it. No C library. Blood starts real programs only, no .cmd files.
// Build with -DTOOL=u\"clang\" (or wasm-ld, lld-link) and -DZIG=u\"path to zig.exe and a space\"
typedef unsigned short W; typedef void*H; typedef unsigned long D; typedef int B;
__declspec(dllimport) W*GetCommandLineW(void); __declspec(dllimport) D GetEnvironmentVariableW(const W*,W*,D); __declspec(dllimport) H CreateFileW(const W*,D,D,void*,D,D,H);
__declspec(dllimport) B WriteFile(H,const void*,D,D*,void*); __declspec(dllimport) D SetFilePointer(H,long,long*,D); __declspec(dllimport) B CloseHandle(H); __declspec(dllimport) B CreateProcessW(const W*,W*,void*,void*,B,D,void*,const W*,void*,void*);
__declspec(dllimport) D WaitForSingleObject(H,D); __declspec(dllimport) B GetExitCodeProcess(H,D*); __declspec(dllimport) H GetStdHandle(D); __declspec(dllimport) void ExitProcess(unsigned);
struct SI{D cb;W*a,*b,*c;D x,y,xs,ys,xc,yc,fa,flags;W sw,cr;unsigned char*r;H in,out,err;}; struct PI{H p,t;D pi,ti;};
static W b[40000],env[600]; static char o[40000];
static int put(int n,const W*s){while(*s&&n<39990)b[n++]=*s++;b[n]=0;return n;}
void start(void){
 W*c=GetCommandLineW();int q=0;while(*c&&(q||(*c!=' '&&*c!='\t'))){if(*c=='"')q=!q;c++;}
 int n=put(0,ZIG TOOL u" ");n=put(n,c);
 if(GetEnvironmentVariableW(u"WRAP_LOG",env,600)){H f=CreateFileW(env,4,3,0,4,0,0);if(f!=(H)-1){int i=0;for(;i<n;i++)o[i]=(char)b[i];o[i++]='\n';D w;SetFilePointer(f,0,0,2);WriteFile(f,o,i,&w,0);CloseHandle(f);}}
 static struct SI s;static struct PI p;s.cb=sizeof s;s.flags=0x100;s.in=GetStdHandle((D)-10);s.out=GetStdHandle((D)-11);s.err=GetStdHandle((D)-12);
 if(!CreateProcessW(0,b,0,0,1,0,0,0,&s,&p))ExitProcess(97);
 WaitForSingleObject(p.p,0xffffffff);D r=1;GetExitCodeProcess(p.p,&r);ExitProcess(r);
}
