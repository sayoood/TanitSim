// The four symbols and the start point that Microsoft's build tools would bring
typedef unsigned long long U; typedef __builtin_va_list V;
int _fltused=0x9875; int __stdcall _DllMainCRTStartup(void*h,unsigned long r,void*p){return 1;}
unsigned long _tls_index=0;
#pragma section(".tls",long,read,write)
#pragma section(".tls$ZZZ",long,read,write)
__declspec(allocate(".tls")) char _tls_start[8]={0}; __declspec(allocate(".tls$ZZZ")) char _tls_end[8]={0};
static void*none[1]={0};
struct T{U a,b,c,d;unsigned x,y;}; extern const struct T _tls_used; const struct T _tls_used={(U)&_tls_start,(U)&_tls_end,(U)&_tls_index,(U)&none,0,0x00400000};
#pragma comment(linker,"/include:_tls_used")
__declspec(dllimport) int __stdio_common_vsprintf(U o,char*b,U n,const char*f,void*l,V v);
int snprintf(char*b,U n,const char*f,...){V v;__builtin_va_start(v,f);int r=__stdio_common_vsprintf(2,b,n,f,0,v);__builtin_va_end(v);return r;}
int printf(const char*f,...){return 0;}
__asm__(".globl _setjmp\n_setjmp:\n jmp __intrinsic_setjmp\n");
