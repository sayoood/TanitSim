// Ten typical mistakes, one per function
#include <stdint.h>
#include <stddef.h>
#define OUT extern "C" __attribute__((visibility("default"),noinline))
static unsigned char heap[1<<16]; static size_t top=0; static void* last=nullptr;
OUT int f1_bounds(int i){int a[4]={1,2,3,4};a[i]=99;return a[0]+a[3];}
OUT int f2_overflow(int x){return x+1000;}
OUT int f3_after_free(){int*p=new int[4];p[0]=5;delete[] p;int*q=new int[4];q[0]=77;return p[0];}
OUT int f4_uninit(int k){int v;if(k>0)v=3;return v;}
OUT int f5_double_free(){int*p=new int(5);delete p;delete p;int*a=new int(1);int*b=new int(2);*b=9;return *a;}
static int* give(){int local=42;return &local;} OUT int f6_dangling(){return *give();}
enum class Lamp{Red,Yellow,Green}; static int drive(Lamp l){switch(l){case Lamp::Red:return 0;case Lamp::Green:return 1;}return -7;} OUT int f7_missing_case(int k){return drive((Lamp)k);}
OUT int f8_narrow(int x){uint8_t b=x;return b;}
OUT int f9_null(int k){int v=5;int*p=k?&v:nullptr;return *p;}
OUT int f10_iterate(int n){int*d=new int[2]{1,2};int*p=d;int s=0;for(int i=0;i<2;i++){s+=p[i];if(i==0){int*e=new int[4]{8,8,8,8};delete[] d;int*g=new int[2]{100,100};(void)e;(void)g;d=e;}}return s+n;}
