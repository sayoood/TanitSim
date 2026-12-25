import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto'
const names=process.argv.slice(2),all=[]
for(const name of names){
 const j=JSON.parse(fs.readFileSync('f-'+name+'.json'));const g=j.gltf['1k'].gltf;const dir=path.join('dl',name);fs.mkdirSync(path.join(dir,'textures'),{recursive:true})
 const items=[[g.url,path.basename(g.url)],...Object.entries(g.include).map(([k,v])=>[v.url,k])]
 if(j.Alpha?.['1k']?.jpg)items.push([j.Alpha['1k'].jpg.url,'textures/'+name+'_alpha_1k.jpg'])
 for(const [u,k] of items){const r=await fetch(u,{headers:{'User-Agent':'asset-fetch/1.0'}});if(!r.ok)throw new Error(u+r.status);const b=Buffer.from(await r.arrayBuffer());fs.writeFileSync(path.join(dir,k),b);all.push([name,k,b.length,crypto.createHash('sha256').update(b).digest('hex'),u].join(' '))}
}
fs.appendFileSync('downloads.log',all.join('\n')+'\n');console.log('ok',all.length)
