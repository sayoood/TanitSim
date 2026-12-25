import * as T from 'three'

// K5a, 750 mm. Separate horizontal rings at the reflective sheeting seams.
// The top lip returns down the bore, leaving an actual opening.
export function worksite({geom,ob,A,illuminance,orange,black,metal,white,yellow,sign}){
 const vinyl=new T.MeshStandardMaterial({vertexColors:true,roughness:.52})
 const profile=[[.172,0],[.172,.043],[.167,.05],[.16,.057],[.155,.075],[.13,.221],[.13,.225],[.107,.351],[.105,.355],[.086,.468],[.086,.472],[.064,.596],[.062,.598],[.04,.724],[.042,.73],[.042,.746],[.038,.75],[.028,.75],[.026,.745],[.026,.72],[.068,.43]]
 const body=geom.sleeve=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),28).toNonIndexed()
 const color=[],verts=body.getAttribute('position')
 for(let i=0;i<verts.count;i+=3){
  const y=(verts.getY(i)+verts.getY(i+1)+verts.getY(i+2))/3
  const bore=i/6%(profile.length-1)>=17
  const band=y>.221&&y<.355||y>.468&&y<.598
  const c=new T.Color(bore?0x622612:band?0xf5f2e7:y<.057?0xb33e0d:0xf8560c)
  for(let j=0;j<3;j++)color.push(c.r,c.g,c.b)
 }
 body.setAttribute('color',new T.Float32BufferAttribute(color,3))
 const shape=new T.Shape()
 const corners=[[-.169,-.194],[.169,-.194],[.194,-.169],[.194,.169],[.169,.194],[-.169,.194],[-.194,.169],[-.194,-.169]]
 shape.moveTo(...corners[0]);for(const xy of corners.slice(1))shape.lineTo(...xy)
 shape.closePath()
 geom.rubberFoot=new T.ExtrudeGeometry(shape,{depth:.028,bevelSize:.006,bevelThickness:.006,bevelSegments:2}).rotateX(-Math.PI/2).translate(0,.006,0)
 const rubber=new T.MeshStandardMaterial({color:0x28272a,roughness:.91})
 const forms=A.forms.clone();forms.repeat.set(3.1,1.3);forms.needsUpdate=true
 const concrete=new T.MeshStandardMaterial({map:forms,roughness:.85,color:0xdfd5c7})
 for(const m of [vinyl,rubber,concrete])illuminance.affect(m)
 for(let s=302;s<412;s+=3){
  const d=3.92+Math.max(0,335-s)*.12
  ob(s,d,.006,1,1,1,vinyl,'sleeve')
  ob(s,d,.006,1,1,1,rubber,'rubberFoot',.139*Math.sin(s*3))
 }
 for(let s=333;s<405;s+=9.54){
  ob(s,4.52,1.17,.145,.16,.138,rubber)
  ob(s,4.52,1.31,.085,.136,.085,yellow,'cyl')
  ob(s,4.282,.726,.043,.253,.251,white)
  ob(s,4.256,.727,.015,.087,.249,orange)
 }
 const warning=sign('TRAVAUX','30 m','#b45411')
 ob(272,11.38,1.94,2.38,1.19,1,warning,'plane')
 ob(272.052,11.38,1.94,2.41,1.22,.082,metal)
 for(const d of [10.55,12.21]){
  ob(272.15,d,1.196,.061,2.39,.061,metal)
  ob(272.15,d,.242,.292,.172,.72,rubber)
 }
 // Perimeter rails with toe boards and scaffold posts fixed to each deck.
 ob(366,18.96,.028,16.71,.56,48.08,concrete)
 for(let j=0;j<6;j++){
  const y=.5+3.41*j
  for(let s=346;s<390;s+=8)ob(s,18.96,y,16.68,.42,8,concrete)
  if(j<5)for(let s=345;s<390;s+=6)for(let d=11.36;d<26;d+=7)ob(s,d,y+1.705,.52,3,.52,concrete)
  for(let s=342.2;s<390;s+=2.95)ob(s,10.73,y+.77,.047,1.15,.048,metal)
  ob(366,10.692,y+.31,.063,.17,47.91,orange)
  for(const height of [.786,1.27])ob(366,10.692,y+height,.051,.056,47.91,orange)
 }
 ob(381,9.42,31.7,2.1,2,2.14,metal)
 ob(366,9.42,25.9,.046,13.04,.052,black)
 ob(366,9.42,19.35,.43,.48,.42,yellow)
 ob(366,9.42,18.96,.08,.31,.08,metal)
 return warning
}
