import {solid} from './interiors.js'

// Template dimensions are editable tile counts, not manufacturer specifications.
export const catalog={
 lock:['Lockstitch','SNLS',2,1,'#3387a0'],over:['Overlock','OL',2,1,'#28896a'],
 flat:['Flatlock','FL',2,1,'#955eac'],tack:['Bartack','BT',2,1,'#c76739'],
 hole:['Buttonhole','BH',2,1,'#586bc1'],button:['Button attach','BA',2,1,'#b04264'],
 cut:['Cutting table','CUT',4,2,'#278880'],fuse:['Fusing press','FUS',3,2,'#ba6038'],
 iron:['Ironing table','IR',2,1,'#586daf'],qc:['Inspection table','QC',2,1,'#278852'],
 rack:['Fabric rack','RK',3,1,'#715393'],cart:['Bundle trolley','WIP',1,1,'#407980']
}
export const states=['Running','Idle','Maintenance']
export function equipmentIssue(d){
 const list=d.machines||[],codes=new Set(),occupied=new Set()
 if(list.length>250)return 'Use up to 250 stations per map.'
 for(const m of list){
  const code=m.code.trim().toUpperCase()
  if(!code||codes.has(code))return 'Give every station a unique equipment ID.'
  codes.add(code)
  if(m.x<0||m.y<0||m.x+m.w>d.width||m.y+m.h>d.height)return 'Keep '+code+' inside the map.'
  if(d.buildings?.some(b=>m.x<b.x+b.w&&m.x+m.w>b.x&&m.y<b.y+b.h&&m.y+m.h>b.y))return 'Place equipment inside a floor plan or outside building footprints.'
  for(let y=m.y;y<m.y+m.h;y++)for(let x=m.x;x<m.x+m.w;x++){
   const i=y*d.width+x
   if(occupied.has(i)||solid.includes(d.tiles[i])||d.tiles[i]==='D')return 'Keep '+code+' clear of equipment, obstacles and doorways.'
   occupied.add(i)
  }
 }
}
export function inspectMachine(layout,x,y){
 let best=17,result
 for(const m of layout?.machines||[]){
  const a=Math.max(m.x*16,Math.min(x,(m.x+m.w)*16)),b=Math.max(m.y*16,Math.min(y,(m.y+m.h)*16))
  const distance=Math.hypot(x-a,y-b)
  if(distance>=best)continue
  best=distance
  const type=catalog[m.machine][0]
  result={id:m.id,effects:m.effects,type:'object',role:type,name:m.code,x:a,y:b,message:[
   m.operation,m.line&&'Line '+m.line,m.status,m.cycle?m.cycle+' s / cycle':'',
   m.staff+(m.staff===1?' operator':' operators'),m.model,m.notes
  ].filter(Boolean).join(' · ')}
 }
 return result
}
const sprites=new Map()
export function equipmentArt(key){
 if(sprites.has(key))return sprites.get(key)
 const color=catalog[key][4],canvas=document.createElement('canvas')
 canvas.width=32;canvas.height=16
 const c=canvas.getContext('2d'),ink='#193443',steel='#a8c1bc',white='#fffbda'
 const r=(x,y,w,h,t)=>{c.fillStyle=t;c.fillRect(x,y,w,h)}
 r(0,0,32,16,ink);r(1,1,30,13,'#b5c7bb');r(2,2,28,10,'#f2dfac');r(1,12,30,2,color)
 if(key==='rack'||key==='cart'){
  r(2,2,28,10,ink)
  for(let i=0;i<4;i++){
   r(3+i*7,3,5,8,['#ec8453','#70c6c6','#c1a0ef','#e6c353'][i])
   r(4+i*7,4,2,6,white)
  }
  if(key==='cart'){r(0,0,32,2,steel);r(4,13,5,3,ink);r(23,13,5,3,ink)}
 }else if(key==='cut'||key==='qc'){
  r(3,3,18,8,color);r(5,4,14,1,white);r(7,5,1,5,white);r(15,5,1,5,white)
  r(22,2,7,9,ink);r(23,3,5,7,white)
  for(let i=0;i<3;i++)r(24,4+i*2,3,1,color)
 }else if(key==='fuse'){
  r(2,2,28,10,ink);r(4,3,18,7,steel)
  for(let i=0;i<6;i++)r(5+i*3,3,1,7,'#537475')
  r(23,3,6,4,'#5addac');r(25,8,3,2,'#ff8b45')
 }else if(key==='iron'){
  r(4,2,24,10,color);r(12,3,8,8,ink);r(10,5,12,4,ink);r(12,5,8,4,white);r(14,6,5,2,steel)
 }else{
  r(3,6,10,5,color);r(6,9,18,2,ink);r(8,2,14,5,ink);r(17,4,6,6,ink)
  r(9,3,12,3,white);r(18,5,3,4,steel);r(9,6,1,3,ink);r(13,4,6,1,color)
  r(22,3,2,4,color)
  for(let i=0;i<(key==='over'?3:key==='flat'?2:1);i++)r(25+i*2,3,1,6,color)
  if(key==='button'||key==='hole'||key==='tack')r(3,3,4,3,ink)
 }
 sprites.set(key,canvas)
 return canvas
}
export function drawEquipment(ctx,d,{size,left,top,preview,editing,selected,collision}){
 for(const m of d.machines||[]){
  const x=left+m.x*size,y=top+m.y*size,w=m.w*size,h=m.h*size
  ctx.save();ctx.translate(x+w/2,y+h/2);ctx.rotate(m.turn*Math.PI/2)
  const [a,b]=m.turn%2?[h,w]:[w,h]
  ctx.drawImage(equipmentArt(m.machine),-a/2,-b/2,a,b)
  ctx.restore()
  if(collision){ctx.fillStyle='#cc504950';ctx.fillRect(x,y,w,h)}
  ctx.fillStyle=['#41dd94','#ffcd52','#ff7259'][states.indexOf(m.status)]
  ctx.fillRect(x+2,y+2,Math.min(5,w/4),Math.min(5,h/4))
  if(editing&&size>=15){
   ctx.font='bold 10px monospace';ctx.textAlign='center'
   const len=Math.min(w,ctx.measureText(m.code).width+6)
   ctx.fillStyle='#163635ec';ctx.fillRect(x+(w-len)/2,y+h-10,len,11)
   ctx.fillStyle='#fff';ctx.fillText(m.code,x+w/2,y+h-1,len-3)
  }
  if(!preview&&selected===m){ctx.strokeStyle='#ffcf48';ctx.lineWidth=3;ctx.strokeRect(x,y,w,h)}
 }
}
