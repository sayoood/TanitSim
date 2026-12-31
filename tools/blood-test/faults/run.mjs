import fs from 'node:fs'
const C={f1_bounds:[6],f2_overflow:[2147483000],f3_after_free:[],f4_uninit:[0],f5_double_free:[],f6_dangling:[],f7_missing_case:[1],f8_narrow:[300],f9_null:[0],f10_iterate:[0]}
for(const [n,a] of Object.entries(C)){const m=await WebAssembly.instantiate(fs.readFileSync(process.argv[2]),{});const e=m.instance.exports;if(!e[n]){console.log(n,'not there');continue}try{console.log(n,'returns',e[n](...a))}catch(x){console.log(n,'STOPS:',x.message,e.blood_last_trap_code?'code '+e.blood_last_trap_code():'')}}
