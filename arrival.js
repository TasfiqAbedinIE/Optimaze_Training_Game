const ink='#172f40',glass='#38728a',cream='#fff0c7',gold='#ffbf42'
export function arrival(canvas,shirt=gold){
 const c=canvas.getContext('2d')
 const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)}
 function label(s,x,y,size,color=cream){
  c.font='bold '+size+'px monospace';c.textAlign='center';c.fillStyle=color;c.fillText(s,x,y)
 }
 function circle(x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,7);c.fill()
 }
 function tree(x,y,r){
  box(x-3,y-r,6,r,'#764e40')
  for(const [dx,dy] of [[0,0],[-.6,-.3],[.6,-.35],[0,-.95]]){
   for(const [off,k,col] of [[0,.8,'#215854'],[-.2,.72,'#368562'],[-.42,.53,'#79ad55'],[-.65,.31,'#b9ce61']])
    circle(x+dx*r,y+(dy+off-1)*r,r*k,col)
  }
 }
 function backdrop(){
  const sky=c.createLinearGradient(0,0,0,118)
  sky.addColorStop(0,'#75c9e1');sky.addColorStop(1,'#ffe6b5')
  box(-700,0,2040,290,sky)
  circle(405,38,29,'#ffefb0')
  for(let x=-700;x<1340;x+=163){
   const y=21+13*Math.sin(x)
   for(let i=0;i<5;i++)circle(x+i*13,y,8+i%3*5,'#fff6d9')
   box(x-10,y,74,8,'#fff6d9')
   box(x,60,42,68,'#90babe');box(x+45,49,33,88,'#9fc5c2')
  }
  for(const x of [61,85,544]){
   box(x,13,12,70,'#b5533b');box(x,13,4,70,'#e68655')
   for(let i=21;i<55;i+=17)box(x,i,12,7,cream)
   box(x-2,10,16,4,ink)
  }
  for(const [x,y,w] of [[-550,59,772],[405,52,810],[152,78,330]]){
   box(x,y,w,73,'#d98050');box(x,y,w,6,'#a75942');box(x-3,y-4,w+6,5,ink)
   box(x,y+29,w,3,'#ffc280')
   for(let a=x+6;a<x+w-20;a+=26)for(let b=y+9;b<114;b+=26){
    box(a,b,21,16,ink);box(a+1,b+2,19,13,glass)
    box(a+1,b+9,19,6,'#6399a4');box(a+10,b,2,16,ink);box(a-1,b+16,23,2,cream)
   }
  }
  box(-700,120,2040,100,'#c4b59e')
  for(let x=-620;x<1300;x+=55){
   if(x<265||x>377)tree(x,135,17+7*Math.sin(x))
  }
  for(const [x,w] of [[-700,966],[374,966]]){
   box(x,109,w,35,'#ebc992');box(x,106,w,5,'#995443')
   for(let a=x;a<x+w;a+=35)box(a,110,4,34,'#c68c61')
   box(x,137,w,9,'#296453')
   for(let a=x;a<x+w;a+=9)circle(a,137,6,'#76a84b')
  }
  for(const x of [250,374]){
   box(x,75,16,72,ink);box(x+2,77,11,68,cream);box(x+10,78,4,67,'#bc8057')
   box(x-2,141,20,7,ink)
   for(let i=0;i<5;i++)box((x===250?266:354)+4*i,92,2,51,ink)
  }
  box(242,61,156,25,ink);box(240,58,160,4,gold)
  label('OPTIMIZAR',320,79,18)
  box(294,86,52,12,'#276362');label('GATE 01',320,95,9)
  box(393,104,41,42,cream);box(389,100,49,6,ink);box(397,109,33,19,ink)
  box(399,111,13,15,glass);box(414,111,14,15,glass);label('SECURITY',413,139,8,ink)
  for(const x of [115,479,523])tree(x,151,30)
  box(-700,148,2040,46,'#e6cfac')
  for(let a=-700;a<1330;a+=45)box(a,149,1,41,'#d9ba98')
  box(-700,170,2040,1,'#d9ba98')
  box(-700,193,2040,97,'#495566')
  for(let a=-700;a<1330;a+=32){
   box(a,188,32,6,a%64===4?cream:ink)
   box(a,213,18,2,cream);box(a,265,18,2,cream)
   box(a,237,32,7,a%64===4?gold:ink)
   box(a,231,32,6,'#588647');circle(a+9,231,5,'#92b957')
  }
 }
 function vehicle(x,y,color,bus=false){
  const w=bus?111:48,h=bus?41:21
  box(x-3,y-4,w+6,6,'#27344788')
  box(x,y-h+8,w,h-12,ink);box(x+5,y-h,w-12,12,ink)
  box(x+1,y-h+10,w-2,h-16,color)
  box(x+6,y-h+1,w-14,3,color)
  for(let a=7;a<w-9;a+=bus?14:17){
   box(x+a,y-h+5,bus?12:14,bus?13:6,glass)
   box(x+a,y-h+5,3,bus?13:6,'#91ced3')
  }
  if(bus){
   box(x+1,y-20,w-2,4,cream);label('STAFF',x+51,y-8,8,ink)
   box(x+76,y-36,14,31,ink);box(x+78,y-33,10,22,glass)
  }
  box(x+w-5,y-10,5,3,'#fff1a0');box(x,y-10,3,3,'#fc5340')
  for(const a of [10,w-12]){circle(x+a,y-5,6,ink);circle(x+a,y-5,3,'#b4bfbc')}
 }
 function person(x,y,color,walk,guard=false,stop=false){
  box(x-9,y-2,20,3,'#593c3944')
  for(const i of [-1,1]){
   const a=x+3*i+walk*i
   box(a-2,y-9,4,8,ink);box(a-2,y-3,5,3,'#131f31')
   box(x+i*6-1,y-18,3,9,'#bd704a')
  }
  box(x-5,y-19,11,11,color);box(x-5,y-10,11,2,ink)
  box(x-5,y-28,11,10,'#e49a62');box(x-6,y-30,12,5,'#372839')
  if(guard){
   box(x-6,y-32,13,5,ink);box(x-7,y-28,15,2,'#285476')
   box(x,y-31,2,3,gold);box(x+2,y-17,3,3,gold)
   for(const i of [-2,3])box(x+i,y-24,1,2,ink)
   if(stop){box(x+6,y-22,3,9,color);box(x+5,y-25,5,6,'#f8b278')}
  }else{
   box(x-5,y-26,11,6,'#372839');box(x-4,y-17,9,9,ink);box(x-3,y-14,7,4,'#477484')
  }
 }
 const still=document.createElement('canvas')
 still.width=0
 let start,skip=false
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 function render(now){
  start??=now
  const t=reduced.matches||skip?9:(now-start)/1000
  const width=Math.min(1800,Math.max(220,Math.round(canvas.clientWidth*288/Math.max(1,canvas.clientHeight))))
  if(canvas.width!==width||still.width!==width){
   canvas.width=still.width=width;still.height=288
   c.translate(Math.floor(width/2)-320,0);backdrop()
   still.getContext('2d').drawImage(canvas,0,0)
  }
  c.drawImage(still,320-Math.floor(width/2),0)
  const progress=(s,d)=>Math.min(1,Math.max(0,(t-s)/d))
  const step=p=>p>0&&p<1?Math.round(2*Math.sin(t*17)):0
  const g=progress(4,1.3)
  for(const i of [-1,1])person(320+i*(38-19*g),141+14*g,'#326194',step(g),true,g===1)
  const bus=167-1200*(1-progress(0,2.3))**2+1100*progress(5.6,3)**2
  vehicle(bus,210,'#f3aa2f',true)
  for(let i=0;i<4;i++){
   const p=progress(2.25+i*.43,1.8)
   if(!p)continue
   const x=250+p*[32,112,10,70][i],y=190-p*[27,24,14,10][i]
   person(x,y,['#ce5342','#238982','#8865ad',shirt][i],step(p))
   if(i===3){label('YOU',x,y-39,9,ink);box(x-2,y-37,5,3,gold)}
  }
  for(const dir of [1,-1]){
   c.save();c.translate(320,0);c.scale(dir,1)
   for(let i=0;i<16;i++){
    const x=(i*127+(reduced.matches?0:now*.105)+dir*55+2032)%2032-1016
    vehicle(Math.round(x),dir===1?230:282,['#ec6650',cream,'#35b5ad','#769bec',gold][i%5])
   }
   c.restore()
  }
  return t>=5.3
 }
 return {render,finish(){skip=true}}
}
