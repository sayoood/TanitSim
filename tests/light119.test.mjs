// The sun and the clear sky of the page (src/real-light.js) against the numbers of the path tracer's sky (real/lightlib.py), and simple truths about light.
import fs from 'node:fs'
import test from 'node:test';import assert from 'node:assert/strict'
import {sunlight,skylight,shot} from '../src/real-light.js'
const dir=(az,h)=>{const a=az*Math.PI/180,q=h*Math.PI/180;return [Math.cos(q)*Math.cos(a),Math.sin(q),-Math.cos(q)*Math.sin(a)]}
const near=(a,b,part,what)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<=part*b[i]+.004,`${what} ${i}: ${v.toFixed(4)} and ${b[i]}`))
test('sunlight after the air equals the numbers of the path tracer',()=>{near(sunlight(dir(60,21)),[.84,.68,.48],.03,'sun at 21 degrees')})
test('mean light of the clear sky equals the numbers of the path tracer',()=>{near(shot(dir(60,21)).open,[.028,.045,.074],.12,'sky')})
test('a low sun is redder and weaker than a high one',()=>{const lo=sunlight(dir(0,4)),hi=sunlight(dir(0,50));assert.ok(lo[0]/lo[2]>2.5*hi[0]/hi[2]);assert.ok(lo.every((v,i)=>v<hi[i]))})
test('the sky away from the sun is blue, and brighter near the sun',()=>{const s=dir(60,30),away=skylight(dir(240,50),s),close=skylight(dir(60,38),s);assert.ok(away[2]>1.8*away[0]);assert.ok(close[0]>away[0])})
test('exposure and white balance keep a grey surface in the open grey and bright',()=>{for(const h of [7,21,44]){const s=shot(dir(100,h)),v=s.light.map((l,i)=>(l*s.sun[1]+s.open[i])*s.wb[i]*s.e);assert.ok(Math.max(...v)/Math.min(...v)<1.9,`tint at ${h}: ${v.map(x=>x.toFixed(2))}`);assert.ok(Math.abs((v[0]+v[1]+v[2])/3-1.9)<.02)}})
test('the light pass needs no more than the 16 pictures that every graphics card can hold',()=>{
 const t=fs.readFileSync(new URL('../src/real-light.js',import.meta.url),'utf8'),a=t.slice(t.indexOf("name:'real-light'")),n=[...a.slice(0,a.indexOf('void main')).matchAll(/uniform sampler2D ([^;]+);/g)].flatMap(m=>m[1].split(','))
 assert.ok(n.length>10&&n.length<=16,n.length+' pictures: '+n.join(' '));assert.equal(new Set(n).size,n.length)
})
