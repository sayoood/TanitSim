# The same mistakes in Blood: which ones does the compiler refuse?
F={
'f1_bounds':'''@export("f1_bounds") pub fn f1(i: i32) -> i32 {
    let a: [i32; 4] = [1, 2, 3, 4]
    a[i.to_u64()] = 99
    a[0] + a[3]
}''',
'f2_overflow':'''@export("f2_overflow") pub fn f2(x: i32) -> i32 { x + 1000 }''',
'f3_after_free':'''fn eat(move v: Vec<i32>) { }
@export("f3_after_free") pub fn f3() -> i32 {
    let p: Vec<i32> = [5, 0, 0, 0]
    eat(move p)
    let q: Vec<i32> = [77, 0, 0, 0]
    p[0] + q[1]
}''',
'f4_uninit':'''@export("f4_uninit") pub fn f4(k: i32) -> i32 {
    let v: i32
    if k > 0 { v = 3 }
    v
}''',
'f5_double_free':'''fn eat(move v: Box<i32>) { }
@export("f5_double_free") pub fn f5() -> i32 {
    let p = Box.new(5i32)
    eat(move p)
    eat(move p)
    1
}''',
'f6_dangling':'''fn give() -> [i32] {
    let local: Vec<i32> = [42]
    local[0..1]
}
@export("f6_dangling") pub fn f6() -> i32 { give()[0] }''',
'f7_missing_case':'''@derive(Copy) pub enum Lamp { Red, Yellow, Green }
fn drive(l: Lamp) -> i32 { match l { .Red => 0, .Green => 1 } }
@export("f7_missing_case") pub fn f7(k: i32) -> i32 { drive(if k == 1 { Lamp.Yellow } else { Lamp.Red }) }''',
'f8_narrow':'''@export("f8_narrow") pub fn f8(x: i32) -> i32 {
    let b: u8 = x.to_u8()
    b.to_i32()
}''',
'f8b_narrow_implicit':'''@export("f8b_narrow") pub fn f8(x: i32) -> i32 {
    let b: u8 = x
    b.to_i32()
}''',
'f9_null':'''@export("f9_null") pub fn f9(k: i32) -> i32 {
    let p: Option<i32> = if k != 0 { .Some(5) } else { .None }
    p + 0
}''',
'f10_iterate':'''@export("f10_iterate") pub fn f10(n: i32) -> i32 {
    let d: Vec<i32> = [1, 2]
    let s = n
    for x in d {
        s += x
        d.push(8)
    }
    s
}''',
'f11_race':'''pub fn f11() -> u64 needs { std.tasks.Tasks } {
    let n: u64 = 0
    scope {
        let a = fork { n += 1 }
        let b = fork { n += 1 }
        std.tasks.Task.join_ok(move a)
        std.tasks.Task.join_ok(move b)
    }
    n
}''',
'f12_overlap':'''fn add(a: [f32], mut b: [f32]) { for i in 0..b.len() { b[i] = a[i] + 1.0 } }
@export("f12_overlap") pub fn f12() -> f32 {
    let v: Vec<f32> = [1.0, 2.0, 3.0]
    add(v[0..2], mut v[1..3])
    v[2]
}'''}
import sys,subprocess,os,re
B=os.environ['BLOOD']  # run in an empty folder with a package.blood that has ffi: Ffi { symbols: ["f*"] }
for k,c in F.items():
    open('main.blood','w',newline='\n').write('namespace faults\n\n'+c+'\n')
    r=subprocess.run([B,'--no-color','check'],capture_output=True,text=True,encoding='utf8');o=(r.stdout+r.stderr).strip()
    if r.returncode==0:
        q=subprocess.run([B,'build','faults','--target','wasm32-unknown-unknown','--emit','cdylib','-o',k+'.wasm'],capture_output=True,text=True,encoding='utf8') if 'export' in c else None
        print('##',k,'CHECK OK;',(q.stdout+q.stderr).strip()[:160] if q else '')
    else:print('##',k,'REFUSED:',re.sub(r'\s+',' ',o)[:330])
