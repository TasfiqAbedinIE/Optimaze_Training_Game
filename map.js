const c=document.querySelector('canvas').getContext('2d')
const ink='#293f40',cream='#fff1bc'
function r(x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)}
function box(x,y,w,h,col){r(x,y,w,h,ink);r(x+2,y+2,w-4,h-4,col)}
let seed=82
const rand=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n)
// Footprints and entrances share the same world coordinates as navigation.
export const sites=[
 [86,182,58,94,'east','#c45b40','#ff9261'],
 [178,55,158,88,'south','#377e99','#75c7d6'],
 [384,166,76,56,'south','#92609a','#d495c3'],
 [208,222,64,84,'west','#388476','#74cda2'],
 [522,101,58,82,'west','#ce8839','#ffc65a'],
 [50,70,98,68,'south','#ad5868','#f59896'],
 [364,62,88,66,'south','#5366a1','#acb5ef']
]
export const doors=sites.map(([x,y,w,h,side])=>side==='south'?[x+w/2,y+h+18]:[side==='east'?x+w+14:x-14,y+h*.6|0])
const trees=[[9,36],[33,46],[57,32],[12,68],[93,41],[113,53],[152,30],
 [213,34],[237,28],[305,37],[332,31],[363,51],[390,33],[458,32],[486,36],[563,34],[590,28],
 [18,132],[10,165],[24,213],[48,221],
 [292,249],[313,234],
 [245,353],[269,344],[349,323],[373,341],[20,357],[47,353],[138,358],
 [547,232],[574,219],[591,246],[489,327],[513,343],[465,351],[571,338],[593,319]]
const blocked=new Uint8Array(600*360)
for(const [x,y] of trees){
 for(let j=Math.max(0,y-43);j<Math.min(360,y+16);j++)
  blocked.fill(1,j*600+Math.max(0,x-20),j*600+Math.min(600,x+21))
}
export function clear(x,y){
 if(blocked[y*600+x])return false
 return x>=10&&x<=590&&y>=16&&y<=343&&!sites.some(([a,b,w,h])=>x>a-10&&x<a+w+10&&y>b-16&&y<b+h+16)
}
// Breadth-first search over two-pixel steps. Both input modes use the same footprint.
export function route(x,y,a,b,walkable=clear){
 const id=(x,y)=>Math.round(y/2)*300+Math.round(x/2)
 const start=id(x,y),end=id(a,b),prev=new Int32Array(54000),queue=[start]
 prev[start]=-1
 for(let i=0;i<queue.length;i++){
  const n=queue[i]
  if(n===end){
   const path=[]
   for(let p=n;p!==start;p=prev[p])path.push([p%300*2,Math.floor(p/300)*2])
   return path
  }
  for(const p of [n+1,n-1,n+300,n-300]){
   if(!prev[p]&&walkable(p%300*2,Math.floor(p/300)*2)){prev[p]=n;queue.push(p)}
  }
 }
 return []
}
c.canvas.width=600;c.canvas.height=360
r(0,0,600,360,'#97c960')
for(let i=0;i<4700;i++){
 const x=rand(600),y=rand(360)
 r(x,y,rand(5)+1,2,['#80b855','#b1d96a','#89c459'][rand(3)])
 if(i%34===0){r(x,y,2,4,'#488653');r(x-1,y-1,4,2,i%68?cream:'#fa9661')}
}
const roads=[[0,288,192,34],[156,152,36,150],[158,152,214,36],[336,152,36,112],[336,230,172,34],[406,250,34,110],[472,52,36,210],[474,52,126,34]]
for(const [pad,color] of [[3,'#79a450'],[2,'#b78a4f'],[0,'#efc779']]){
 for(const [x,y,w,h] of roads)r(x-pad,y-pad,w+2*pad,h+2*pad,color)
}
for(const [x,y,w,h] of roads)for(let i=0;i<w*h/62;i++)r(x+rand(w-4),y+rand(h-2),rand(4)+1,2,i%2?'#dbad66':'#ffe09a')
function windowPane(x,y){
 box(x,y,17,14,'#65afbf');r(x+2,y+2,13,3,'#397792')
 for(let i=0;i<5;i++)r(x+3+i,y+10-i,2,1,'#c4f4e3')
 r(x+8,y+1,2,12,ink)
}
sites.forEach(([x,y,w,h,side,base,light],i)=>{
 const south=side==='south',east=side==='east'
 const roof=south?h-32:Math.floor(h*.32)
 r(x+3,y+4,w,h,'#71984b')
 box(x,y,w,h,'#e6ad69')
 r(x+3,y+roof,w-6,h-roof-8,'#ffe2a1')
 box(x,y,w,roof,base)
 for(let j=4;j<roof-2;j+=6){
  r(x+2,y+j,w-4,1,light);r(x+2,y+j+1,w-4,1,'#25394455')
 }
 for(let j=8;j<w-4;j+=14)r(x+j,y+2,2,roof-4,'#28344866')
 r(x+2,y+2,w-4,2,light)
 r(x+2,y+roof,w-4,3,'#ae774a')
 if(south){
  for(let j=6;j<w/2-31;j+=21){
   windowPane(x+j,y+h-22);windowPane(x+w-j-17,y+h-22)
  }
  box(x+w/2-13,y+h-26,26,26,'#604d43')
  r(x+w/2-9,y+h-21,18,21,'#20343a')
  box(x+w/2-17,y+h-32,34,8,light)
  r(x+w/2-14,y+h,28,3,'#947457')
 }else{
  const dx=east?x+w-17:x,dy=doors[i][1]-14
  box(dx,dy,17,29,'#604d43')
  r(dx+(east?4:0),dy+4,13,21,'#20343a')
  box(dx,dy-5,17,7,light)
  for(let j=y+roof+7;j<y+h-17;j+=20)windowPane(x+(east?9:w-26),j)
  r(east?x+w:x-3,dy,3,28,'#947457')
 }
})
function crown(x,y,size,color){
 for(let j=-size;j<=size;j+=2){
  const half=Math.round(Math.sqrt(size*size-j*j))+1
  r(x-half,y+j,half*2,2,color)
 }
}
function leaves(x,y,n){
 const dark=rand(2)?'#287451':'#368247'
 crown(x,y,n,'#205743')
 crown(x,y-2,n-2,dark)
 crown(x-2,y-4,n-4,'#59ab45')
 for(let i=0;i<n;i++)r(x+rand(n)-n/2-2,y-rand(n),3,2,i%3?'#88ce4c':'#b6df62')
}
for(const [x,y] of trees.sort((a,b)=>a[1]-b[1])){
 r(x-12,y-3,26,5,'#6ba049')
 box(x-4,y-14,9,15,'#b57540')
 leaves(x-5,y-16,9)
 leaves(x+5,y-15,9)
 leaves(x,y-24,10)
}
for(const [x,y] of [[183,22],[281,26],[426,43],[529,26],[68,172],[145,170],[24,236],[444,150],[307,295],[210,337],[92,346],[537,270],[563,290],[462,302],[552,353]]){
 leaves(x-8,y,6);leaves(x+6,y,7);leaves(x,y-3,8)
}
for(const [x,y] of [[39,100],[197,42],[265,40],[359,64],[458,54],[542,39],[49,157],[70,211],[55,250],[122,159],[232,207],[302,274],[318,317],[280,354],[70,337],[168,342],[540,200],[560,254],[516,297],[476,282],[554,327],[384,292]]){
 const color=['#ff7484','#fffbea','#ffab41','#b897ff'][rand(4)]
 for(let i=0;i<10;i++){
  const a=x+rand(25)-12,b=y+rand(14)-7
  r(a,b,2,6,'#397f45');r(a-2,b+3,6,2,'#519943')
  const petal=i%3?color:cream
  r(a-2,b-1,6,2,petal);r(a,b-3,2,6,petal);r(a,b-1,2,2,'#ed842d')
 }
}
for(const y of [275,324])box(2,y,14,13,'#dbb478')
for(let j=0;j<5;j++)r(6,291+j*6,12,3,cream)
// Interaction points use the same coordinates as the player and doors.
export const guides=[
 [54,300,'Security guard'],
 [184,294,'Gate junction'],
 [184,178,'North junction'],
 [362,182,'Office junction'],
 [484,244,'East junction']
]
for(const [i,[a,b]] of guides.entries()){
 r(a-10,b+8,21,4,'#644f4380')
 if(i===0){
  // Uniform, reflective vest and peaked cap.
  box(a-7,b-4,14,15,'#284961')
  box(a-9,b-10,18,14,'#f5be43')
  r(a-7,b-4,14,2,cream);r(a-1,b-8,3,10,ink)
  box(a-7,b-21,14,13,'#de9461')
  r(a-4,b-15,2,2,ink);r(a+2,b-15,2,2,ink)
  box(a-8,b-25,16,7,'#355369');r(a-10,b-20,20,2,ink)
  r(a-1,b-23,3,3,'#ffe888')
 }else{
  box(a-3,b-14,7,24,'#b87540')
  for(const [dy,d] of [[-17,1],[-7,-1]]){
   box(a-10,b+dy,21,10,'#176155')
   r(a-5,b+dy+4,11,2,cream)
   for(const k of [-1,1])r(a+2*d,b+dy+4+k*2,2,2,cream)
  }
 }
}
const terrain=c.getImageData(0,0,600,360)
export function drawCampus(ctx,entities,editing=false){
 ctx.putImageData(terrain,0,0)
 drawEntities(ctx,entities,editing)
}
export const roles={Operator:'#238883',Guard:'#386393',Storeman:'#cc762d',Manager:'#4c506a',Employee:'#9364c7',Supervisor:'#e3af32'}
export function drawEntities(ctx,entities,editing=false){
 for(const e of entities){
  const {x,y}=e
  const rect=(a,b,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x+a,y+b,w,h)}
  if(e.type==='zone'){
   if(editing){
    rect(-e.w/2,-e.h/2,e.w,e.h,'#5e39df55')
    ctx.strokeStyle='#4b26ad';ctx.lineWidth=2
    ctx.strokeRect(x-e.w/2,y-e.h/2,e.w,e.h)
   }
   continue
  }
  rect(-10,1,21,4,'#18393455')
  if(e.type==='npc'){
   rect(-7,-12,14,15,ink);rect(-2,-3,4,6,'#bbaa75')
   rect(-9,-15,18,12,ink);rect(-7,-13,14,8,e.uniform||roles[e.role]||roles.Employee)
   rect(-7,-27,14,14,ink);rect(-5,-22,10,8,e.skin||'#ffc582')
   if(e.hair){rect(-6,-26,12,4,e.hair);rect(-6,-23,2,4,e.hair)}
   rect(-3,-20,2,2,ink);rect(2,-20,2,2,ink)
   if(e.stride){
    rect(-6,1+e.stride*2,5,4,ink);rect(2,1-e.stride*2,5,4,ink)
    rect(e.facing<0?-7:5,-21,2,4,'#efa264')
   }
   switch(e.role){
    case 'Guard':
     rect(-8,-28,16,5,'#365882');rect(-9,-24,18,2,ink);rect(-1,-27,3,3,'#ffd961');break
    case 'Operator':
     rect(-7,-26,14,4,'#68cfbb');rect(-5,-17,10,3,'#defaf3');rect(-4,-11,8,7,'#194d56');break
    case 'Manager':
     rect(-3,-13,6,6,cream);rect(-1,-12,2,8,'#b02d46');rect(-5,-21,10,1,ink);break
    case 'Storeman':
     rect(-10,-10,12,11,ink);rect(-9,-9,10,9,'#da9653');rect(-5,-9,2,5,cream);break
    case 'Supervisor':
     rect(-7,-27,14,5,'#ffbe2f');rect(-9,-23,18,2,'#da8520');rect(-7,-9,14,2,cream);break
    default:rect(2,-12,3,4,cream)
   }
   if(e.accessory==='Glasses'){rect(-5,-21,10,1,ink);rect(-5,-20,1,2,ink);rect(4,-20,1,2,ink)}
   if(e.accessory==='Badge'){rect(-5,-11,4,5,cream);rect(-4,-10,2,2,ink)}
   rect(-4,-34,9,5,cream);rect(-1,-30,3,3,cream)
  }else if(e.type==='object'){
   rect(-9,-13,18,16,ink);rect(-7,-11,14,12,'#d87631')
   rect(-7,-11,14,4,'#ffb746');rect(-2,-11,4,9,cream)
  }else{
   rect(-2,-14,5,17,ink);rect(-11,-21,23,16,ink)
   rect(-9,-19,19,12,'#327ab3');rect(-1,-18,3,3,cream);rect(-1,-14,3,6,cream)
  }
 }
}
const sprite=['...kkkk...','..kyyyyk..','.kyywyzyk.','.kyywyzyk.','kyyyyyyyyk','.kkkkkkkk.','.khsssssk.','.ksksksSk.','..kssssk..','.kbwywwbk.','.kbyyyybk.','.ksbyybsk.','..kbbbbk..','..kbbkbk..','..kkk.kkk.']
const colors={k:'#242e39',y:'#409aff',z:'#2256b3',w:'#fff6cc',b:'#2452ab',s:'#ffbb77',S:'#ce794e',h:'#774431'}
export const uniforms={Blue:['#409aff','#2452ab'],Teal:['#2dc9b4','#12695f'],Amber:['#ffbd36','#ac5b19'],Red:['#fc615b','#9d283e'],Violet:['#b38af6','#633eb2'],Green:['#82cb51','#37723f']}
export function wear(name){
 const [y,b]=uniforms[name]||uniforms.Blue
 Object.assign(colors,{y,b,z:b})
 return y
}
export function portrait(canvas,name){
 const [y,b]=uniforms[name],palette={...colors,y,b,z:b},ctx=canvas.getContext('2d')
 sprite.forEach((row,j)=>[...row].forEach((p,i)=>{
  if(palette[p]){ctx.fillStyle=palette[p];ctx.fillRect(i,j,1,1)}
 }))
}
export function draw(x,y,next,t,moving,room,entities=[]){
 y+=15
 if(room)room(t)
 else drawCampus(c,entities)
 if(next>=0){
 let [a,b]=doors[next];b+=12+Math.round(Math.sin(t/230)*2)
 box(a-6,b-24,12,14,'#ffcf39');r(a-1,b-21,2,5,ink);r(a-1,b-15,2,2,ink)
 r(a-3,b-10,6,2,ink);r(a-1,b-8,2,2,ink)
 }
 r(x-10,y-2,21,4,'#644f4380')
 sprite.forEach((row,j)=>[...row].forEach((p,i)=>{
 if(colors[p])r(x-10+i*2,y-30+j*2+(moving&&j>12&&Math.sin(t/65)*(i-5)>0?-2:0),2,2,colors[p])
 }))
}
