import {zoneIssue} from './zone-portals.js'
import {walkIssue} from './walks.js'
import {equipmentIssue} from './equipment.js'
import {solid} from './interiors.js'
// Coordinates are in tiles in map drafts and pixels in story interactions.
export const unit=16
export const templates={
 Office:{w:7,h:5,roof:'#3177a2',wall:'#f5dfa8'},
 Factory:{w:11,h:7,roof:'#b64f3d',wall:'#f0ca8d'},
 Warehouse:{w:9,h:6,roof:'#347f76',wall:'#e2d6b2'}
}
export function entrance(b){
 const x=b.x+b.w/2,y=b.y+b.h/2
 return ({north:[x,b.y-.75],south:[x,b.y+b.h+.75],west:[b.x-.75,y],east:[b.x+b.w+.75,y]})[b.side]
}
// Props are anchored at the lower centre. Dimensions are in map pixels.
export function itemBounds(p,img){
 const scale=(p.scale??100)/1600
 const w=(p.width??img.width)*scale,h=(p.height??img.height)*scale
 const [a,b]=p.turn%2?[h,w]:[w,h]
 return {x:p.x-a/2,y:p.y+.4-b,w:a,h:b}
}
export function passable(d,x,y){
 const r=.375
 return x>=r&&x<=d.width-r&&y>=r&&y<=d.height-r&&
  !blockedTile(d,x,y)&&![...(d.buildings||[]),...(d.machines||[])].some(b=>x>b.x-r&&x<b.x+b.w+r&&y>b.y-r&&y<b.y+b.h+r)&&
  !d.props?.some(p=>{
   if(!p.solid)return false
   const b=itemBounds(p)
   return x>b.x-r&&x<b.x+b.w+r&&y>b.y-r&&y<b.y+b.h+r
  })
}
function blockedTile(d,x,y){
 for(let j=Math.floor(y-.375);j<Math.ceil(y+.375);j++)
  for(let i=Math.floor(x-.375);i<Math.ceil(x+.375);i++)
   if(solid.includes(d.tiles[j*d.width+i]))return true
 return false
}
export function buildingIssue(d){
 const issue=equipmentIssue(d)
 if(issue)return issue
 const buildings=d.buildings||[],names=new Set(),doors=[]
 if(buildings.length>60)return 'Limit reached · 60 buildings per map.'
 for(const b of buildings){
  const name=b.name.trim().toLowerCase()
  if(!name||names.has(name))return 'Give each building a different name.'
  names.add(name)
  if(b.x<1||b.y<1||b.x+b.w>d.width-1||b.y+b.h>d.height-1)
   return 'Leave one tile between buildings and the map edge.'
  if(buildings.some(o=>o!==b&&o.x<b.x+b.w+1&&b.x<o.x+o.w+1&&o.y<b.y+b.h+1&&b.y<o.y+o.h+1))
   return 'Leave at least one walkable tile between buildings.'
  const [x,y]=entrance(b)
  if(!passable(d,x,y)||doors.some(([a,c])=>Math.hypot(a-x,c-y)<1.5))return 'Leave more space at the entrance to '+b.name+'.'
  doors.push([x,y])
 }
 for(const actor of [...d.characters||[],...d.signs||[]]){
  const routeError=walkIssue(actor,(x,y)=>passable(d,x/16,y/16))
  if(routeError)return routeError
  if(actor.x>d.width*16-10||actor.y>d.height*16-17||!passable(d,actor.x/16,actor.y/16)||doors.some(([x,y])=>Math.hypot(x*16-actor.x,y*16-actor.y)<28))
   return 'Keep open ground around '+actor.name+'. Check People & signs.'
 }
 const start=spawnPoint(d)
 if(!passable(d,start.x,start.y))return 'Move the player start onto open ground.'
 return zoneIssue(d,passable,[...doors,[start.x,start.y]])
}
export const spawnPoint=d=>d.spawn||{x:.5,y:d.height-.5}
export function campus(d){
 const buildings=d.buildings||[],spawn=spawnPoint(d)
 const width=d.width*unit,height=d.height*unit
 const doors=buildings.map(b=>entrance(b).map(v=>v*unit))
 const sites=buildings.map(b=>[b.x*unit,b.y*unit,b.w*unit,b.h*unit,b.side])
 const clear=(x,y)=>passable(d,x/unit,y/unit)
 
 // Rasterize on a 4 px lattice for click-to-walk on large maps.
 let blocked
 function route(x,y,a,b){
  if(!clear(a,b))return []
  const cols=width/4,count=cols*height/4
  if(!blocked){
   blocked=new Uint8Array(count)
   for(let i=0;i<d.tiles.length;i++){
    if(!solid.includes(d.tiles[i]))continue
    const col=i%d.width*4,row=Math.floor(i/d.width)*4
    for(let j=Math.max(0,row-1);j<=row+5;j++)blocked.fill(1,j*cols+Math.max(0,col-1),j*cols+Math.min(cols,col+6))
   }
   for(const m of d.machines||[]){
    const col=m.x*4,row=m.y*4
    for(let j=Math.max(0,row-1);j<=row+m.h*4+1;j++)blocked.fill(1,j*cols+Math.max(0,col-1),j*cols+Math.min(cols,col+m.w*4+2))
   }
   for(const [u,v,w,h] of sites){
    for(let j=v/4-1;j<=v/4+h/4+1;j++)blocked.fill(1,j*cols+u/4-1,j*cols+(u+w)/4+2)
   }
   for(const p of d.props||[]){
    if(!p.solid)continue
    const b=itemBounds(p)
    const from=Math.max(0,Math.floor((b.x-.375)*4)+1)
    const to=Math.min(cols,Math.ceil((b.x+b.w+.375)*4))
    for(let j=Math.max(0,Math.floor((b.y-.375)*4)+1);j<Math.min(height/4,(b.y+b.h+.375)*4);j++)
     blocked.fill(1,j*cols+from,j*cols+to)
   }
  }
  const id=(u,v)=>Math.round(v/4)*cols+Math.round(u/4)
  const start=id(x,y),end=id(a,b),prev=new Int32Array(count),queue=new Int32Array(count)
  queue[0]=start;prev[start]=-1
  for(let i=0,n=1;i<n;i++){
   const p=queue[i]
   if(p===end){
    const path=[]
    for(let k=p;k!==start;k=prev[k]){
     const px=k%cols*4,py=Math.floor(k/cols)*4
     path.push([px,py],[(px+prev[k]%cols*4)/2,(py+Math.floor(prev[k]/cols)*4)/2])
    }
    return path
   }
   for(const k of [p+1,p-1,p+cols,p-cols]){
    if(k<cols*2||k>=count-cols||k%cols<2||k%cols>cols-2||blocked[k]||prev[k])continue
    prev[k]=p;queue[n++]=k
   }
  }
  return []
 }
 return {width,height,doors,sites,places:buildings.map(b=>b.id),guides:[],spawn:[spawn.x*unit,spawn.y*unit],clear,route}
}
export function closeToBuilding(b,x,y){
 const dx=Math.max(b.x-x,0,x-b.x-b.w),dy=Math.max(b.y-y,0,y-b.y-b.h)
 return Math.hypot(dx,dy)<=1.5
}
export function drawBuildings(ctx,d,{size,left,top,selected,editing=false,collision=false,preview}){
 const ink='#203638'
 for(const b of d.buildings||[]){
  const w=b.w*unit,h=b.h*unit
  ctx.save()
  ctx.translate(Math.round(left+b.x*size),Math.round(top+b.y*size))
  ctx.scale(size/unit,size/unit)
  const rect=(x,y,a,c,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,a,c)}
  const box=(x,y,a,c,color)=>{rect(x,y,a,c,ink);rect(x+2,y+2,a-4,c-4,color)}
  const roof=h-24
  rect(3,4,w,h,'#182b3044')
  box(0,0,w,h,b.wall)
  box(0,0,w,roof,b.roof)
  rect(2,2,w-4,2,'#ffffff60')
  for(let j=7;j<roof-2;j+=6)rect(2,j,w-4,1,'#111d3255')
  for(let i=9;i<w-8;i+=16)rect(i,3,2,roof-5,'#ffffff30')
  rect(2,roof,w-4,3,'#35272150')
  if(b.kind==='Factory')for(let i=9;i<w-20;i+=32){
   box(i,8,18,10,'#89b3bb');rect(i+3,10,11,2,'#bde8e7')
  }
  for(let i=6;i<w-15;i+=18){
   if(b.side==='south'&&Math.abs(i+6-w/2)<22)continue
   box(i,h-17,13,11,'#52869c');rect(i+2,h-15,9,2,'#bcdee1')
  }
  ctx.save()
  const angle={south:0,north:Math.PI,east:-Math.PI/2,west:Math.PI/2}[b.side]
  ctx.translate(w/2,h/2);ctx.rotate(angle)
  ctx.translate(0,(b.side==='east'||b.side==='west'?w:h)/2)
  const span=b.kind==='Warehouse'?26:16
  box(-span/2,-17,span,17,'#365154')
  if(b.kind==='Warehouse')for(let i=-14;i<-2;i+=3)rect(-10,i,20,1,'#acbabb')
  else rect(2,-8,2,2,'#ffd679')
  box(-span/2-2,-21,span+4,6,'#ffca57')
  rect(-span/2,0,span,3,'#f9da91')
  ctx.restore()
  if(collision||selected===b){
   ctx.strokeStyle=selected===b?'#ffed8b':'#b63f31';ctx.lineWidth=2
   ctx.strokeRect(-5,-5,w+10,h+10)
  }
  if(editing){
   const [a,c]=entrance(b)
   box((a-b.x)*unit-4,(c-b.y)*unit-4,8,8,'#ffdf86')
  }
  if(editing||preview&&(d.buildingNames==='always'||preview.seen?.has(b))){
   ctx.font='bold 11px system-ui';ctx.textAlign='center'
   const len=Math.min(w-6,ctx.measureText(b.name).width+10)
   rect((w-len)/2,h/2-8,len,16,'#14332ded')
   ctx.fillStyle='#fff';ctx.fillText(b.name,w/2,h/2+4,len-5)
  }
  ctx.restore()
 }
 if(editing){
  const {x,y}=spawnPoint(d)
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(left+x*size,top+y*size,7,0,2*Math.PI);ctx.fill()
  ctx.fillStyle='#125bbb';ctx.beginPath();ctx.arc(left+x*size,top+y*size,5,0,2*Math.PI);ctx.fill()
 }
}
