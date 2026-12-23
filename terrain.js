import {drawZones} from './zone-portals.js'
import {garden,office,itemArt} from './items.js'
import {drawEquipment} from './equipment.js'
import {fixtures,detail,solid} from './interiors.js'
import {drawBuildings,itemBounds} from './buildings.js'
export const surfaces={g:'Grass',s:'Soil',c:'Concrete',r:'Road',p:'Path',w:'Water',a:'Sand',f:'Floor tile',b:'Wood'}
export const builtins={tree:'Tree',crate:'Crate',lamp:'Lamp',...garden,...office}
export const blankMap=()=>({format:1,name:'Untitled campus',width:60,height:36,meters:1,tiles:'g'.repeat(2160),props:[],assets:[]})
export const metric=n=>Number(n.toFixed(2))+' m'
export function campusCanvas(layout,onReady){
 const canvas=document.createElement('canvas'),art=artwork()
 canvas.width=layout.width*16;canvas.height=layout.height*16
 const render=()=>renderTerrain(canvas.getContext('2d'),layout,art,{left:0,top:0,size:16})
 render()
 if(layout.assets.length)Promise.all(layout.assets.map(async a=>{
  const image=new Image();image.src=a.src
  try{await image.decode();art[a.id]=image}catch{/* Ignore a damaged decoration. */}
 })).then(()=>{render();onReady()})
 return canvas
}
export function resizeMap(d,width,height){
 const rows=[]
 for(let y=0;y<height;y++){
  const row=d.tiles.slice(y*d.width,(y+1)*d.width)
  rows.push(row.slice(0,width).padEnd(width,d.spawn&&d.tiles.includes('X')?'f':'g'))
 }
 d.tiles=rows.join('')
 d.props=d.props.filter(p=>p.x<width&&p.y<height)
 d.width=width;d.height=height
}
export function paintTiles(d,from,to,tile,size,rectangle=false){
 const cells=d.tiles.split('')
 const put=(x,y)=>{if(x>=0&&x<d.width&&y>=0&&y<d.height)cells[y*d.width+x]=tile}
 const x0=Math.floor(from.x),y0=Math.floor(from.y),x1=Math.floor(to.x),y1=Math.floor(to.y)
 if(rectangle){
  for(let y=Math.min(y0,y1);y<=Math.max(y0,y1);y++)
   for(let x=Math.min(x0,x1);x<=Math.max(x0,x1);x++)put(x,y)
 }else{
  const steps=Math.max(1,Math.abs(x1-x0),Math.abs(y1-y0)),radius=(size-1)/2
  for(let i=0;i<=steps;i++){
   const x=Math.round(x0+(x1-x0)*i/steps),y=Math.round(y0+(y1-y0)*i/steps)
   for(let a=-radius;a<=radius;a++)for(let b=-radius;b<=radius;b++)put(x+a,y+b)
  }
 }
 d.tiles=cells.join('')
}
function sprite(w,h,paint){
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 const ctx=c.getContext('2d')
 paint((color,x,y,width,height)=>{ctx.fillStyle=color;ctx.fillRect(x,y,width,height)})
 return c
}
const ink='#203938',sun='#ffe293'
export function artwork(){
 const art={}
 const palette={w:['#2686ba','#349ad1','#51b5d6'],a:['#f3da9b','#dcbd77','#fff2bf'],b:['#c58956','#dea970','#bd7547'],f:['#e5e9df','#dde2db','#f4f4ea'],g:['#94c960','#80b64f','#aadd6a'],s:['#bc8752','#a57549','#d39e64'],c:['#c7cbc0','#b7bcad','#d8dbd2'],r:['#526267','#47565c','#5c6b70'],p:['#edc577','#dfae62','#f7d692']}
 for(const id of Object.keys(fixtures))palette[id]=palette.f
 for(const [id,colors] of Object.entries(palette)){
  for(let i=0;i<4;i++)art[id+i]=sprite(16,16,r=>{
   r(colors[0],0,0,16,16)
   for(let j=0;j<10;j++)r(colors[j%2+1],(j*7+i*5)%15,(j*j+7*i+j*3)%16,1+j%2,1)
   detail(id,r,i)
   if(id==='c'){r('#adb3a9',0,0,1,16);r('#adb3a9',0,0,16,1)}
  })
 }
 art.tree=sprite(24,32,r=>{
  r('#25422866',2,28,21,4);r(ink,9,16,6,14);r('#ae6d41',11,19,2,10)
  for(const [x,y] of [[1,10],[9,10],[5,2]]){
   r(ink,x+2,y-2,10,16);r(ink,x,y,14,12);r('#337950',x+1,y+1,12,10)
   r('#58a743',x+2,y,10,8);r('#a9d95b',x+3,y,6,3);r('#84be4a',x+2,y+3,3,3)
  }
 })
 art.crate=sprite(16,16,r=>{
  r(ink,0,1,16,15);r('#ae673b',1,2,14,13);r('#eab65e',1,2,14,3)
  for(let i=0;i<10;i++){r('#edb663',2+i,5+i,2,1);r('#edb663',11-i,5+i,2,1)}
 })
 art.lamp=sprite(16,32,r=>{
  r(ink,3,29,10,3);r(ink,6,7,4,23);r('#819999',7,9,1,20);r(ink,2,2,12,10)
  r(ink,5,0,6,2);r(sun,4,4,8,6);r('#fffacf',5,4,5,4)
 })
 return Object.assign(art,itemArt(sprite))
}
// Render only visible tiles, independent of the configured campus size.
export function renderTerrain(ctx,d,art,view){
 const {size,left,top,grid,selected,cursor,preview}=view
 const x=i=>Math.round(i*size+left),y=i=>Math.round(i*size+top)
 const W=ctx.canvas.width,H=ctx.canvas.height
 ctx.imageSmoothingEnabled=false
 ctx.fillStyle='#223b39';ctx.fillRect(0,0,W,H)
 const at=(a,b)=>a<0||b<0||a>=d.width||b>=d.height?'':d.tiles[b*d.width+a]
 for(let j=Math.max(0,Math.floor(-top/size));j<Math.min(d.height,(H-top)/size);j++){
  for(let i=Math.max(0,Math.floor(-left/size));i<Math.min(d.width,(W-left)/size);i++){
   const t=at(i,j),a=x(i),b=y(j),w=x(i+1)-a,h=y(j+1)-b
   ctx.drawImage(art[t+((i*7+j*13+i*j)%4)],a,b,w,h)
   if(t==='T'){
    ctx.fillStyle='#e7ac69'
    if(at(i+1,j)==='T')ctx.fillRect(a+w*.8,b+h*.12,w*.4,h*.68)
    if(at(i-1,j)==='T')ctx.fillRect(a,b+h*.12,w*.25,h*.68)
    if(at(i,j+1)==='T')ctx.fillRect(a+w*.07,b+h*.65,w*.86,h*.35)
    if(at(i,j-1)==='T')ctx.fillRect(a+w*.07,b,w*.86,h*.3)
    if(at(i-1,j)!=='T'&&at(i,j-1)!=='T'&&at(i+1,j)==='T'){
     ctx.fillStyle='#fff8df';ctx.fillRect(a+w*.27,b+h*.25,w*.48,h*.5)
     ctx.fillStyle='#30515a';ctx.fillRect(a+w*.36,b+h*.35,w*.3,h*.07)
    }
   }
   if(view.collision&&solid.includes(t)){ctx.fillStyle='#d1404866';ctx.fillRect(a,b,w,h)}
   if(t==='r'||t==='p'){
    const edge=Math.max(1,Math.round(size/12))
    ctx.fillStyle=t==='r'?'#c8cec0':'#bb8947'
    if(at(i-1,j)!==t)ctx.fillRect(a,b,edge,h)
    if(at(i+1,j)!==t)ctx.fillRect(a+w-edge,b,edge,h)
    if(at(i,j-1)!==t)ctx.fillRect(a,b,w,edge)
    if(at(i,j+1)!==t)ctx.fillRect(a,b+h-edge,w,edge)
    if(t==='r'&&size>=6){
     ctx.fillStyle=sun
     if(at(i-1,j)===t&&at(i+1,j)===t&&at(i,j-1)!==t&&at(i,j+1)!==t)ctx.fillRect(a+w*.2,b+h*.46,w*.6,edge)
     if(at(i,j-1)===t&&at(i,j+1)===t&&at(i-1,j)!==t&&at(i+1,j)!==t)ctx.fillRect(a+w*.46,b+h*.2,edge,h*.6)
    }
   }
   if(grid&&size>=7&&!preview){ctx.fillStyle='#13342836';ctx.fillRect(a,b,w,1);ctx.fillRect(a,b,1,h)}
  }
 }
 ctx.save();ctx.beginPath();ctx.rect(x(0),y(0),x(d.width)-x(0),y(d.height)-y(0));ctx.clip()
 for(const p of [...d.props].sort((a,b)=>a.y-b.y)){
  const img=art[p.type]
  if(!img?.width)continue
  const b=itemBounds(p,img),w=size*b.w,h=size*b.h
  ctx.save()
  ctx.translate(x(p.x),y(p.y)+size*.4-h/2)
  ctx.save()
  ctx.rotate((p.turn||0)*Math.PI/2)
  const [a,c]=p.turn%2?[h,w]:[w,h]
  ctx.drawImage(img,-a/2,-c/2,a,c)
  ctx.restore()
  if(view.collision&&p.solid){ctx.fillStyle='#d1404866';ctx.fillRect(-w/2,-h/2,w,h)}
  if(!preview&&p===selected){ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(-w/2,-h/2,w,h)}
  ctx.restore()
 }
 drawEquipment(ctx,d,view)
 drawBuildings(ctx,d,view)
 drawZones(ctx,d,view)
 if(cursor&&!preview){
  ctx.strokeStyle='#fff';ctx.lineWidth=2
  ctx.strokeRect(x(cursor.x),y(cursor.y),cursor.w*size,cursor.h*size)
 }
 ctx.restore()
}
