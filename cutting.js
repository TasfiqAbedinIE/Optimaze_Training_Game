const screen=document.querySelector('canvas').getContext('2d')
const backdrop=document.createElement('canvas')
backdrop.width=600
backdrop.height=360
let c=backdrop.getContext('2d')
const ink='#233a40',white='#fff4ce',gold='#ffc55c'
function r(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function box(x,y,w,h,color){r(x,y,w,h,ink);r(x+2,y+2,w-4,h-4,color)}
function text(x,y,value,color=white,size=8){
 c.fillStyle=color;c.font='bold '+size+'px monospace';c.textAlign='center';c.fillText(value,x,y)
}
const tables=[[93,110],[363,110],[93,232],[363,232]]
const fixtures=[[287,78,26,36]]
export function walkable(x,y){
 return x>=20&&x<=580&&y>=67&&y<=333&&!fixtures.some(([a,b,w,h])=>x>a-10&&x<a+w+10&&y>b-16&&y<b+h+16)
}
// Concrete tiles, painted aisles and the north wall
r(0,0,600,360,ink)
for(let y=48;y<350;y+=20)for(let x=8;x<592;x+=20){
 r(x,y,20,20,'#879b94')
 r(x,y,19,19,(x+y)%40?'#b4c1ae':'#b9c5b3')
 r(x,y,19,1,'#cad3bc')
}
for(const x of [260,338])r(x,51,3,297,'#ffe17f')
for(const y of [185,203,308])for(const x of [12,342])r(x,y,246,2,'#ffe17f')
for(let y=150;y<294;y+=46)for(let j=0;j<5;j++)r(298-j*2,y+j*2,4+j*4,2,'#f9f2cc')
box(0,0,600,52,'#e5dbba')
r(2,35,596,15,'#427574')
r(2,35,596,3,'#699d8b')
for(let x of [24,106,188,348,430,512]){
 box(x,8,64,25,'#80bdc5')
 r(x+2,11,60,5,'#a3dce0')
 for(let j=0;j<3;j++)r(x+16+j*16,9,2,22,ink)
 r(x,19,64,2,ink)
 r(x-2,33,68,3,'#916947')
}
box(259,7,82,34,'#24504d')
text(300,22,'CUTTING',white,13)
text(300,33,'FLOOR 01',gold)
for(let x of [0,590])r(x,48,10,312,ink)
for(let x of [0,340])box(x,346,260,14,'#457471')
box(260,338,80,22,'#1b6253')
text(300,353,'EXIT',white,11)
const cloth=['#478ab6','#d77358','#9772aa','#388d88']
for(let x of [16,542])for(let y of [73,219]){
 fixtures.push([x,y,42,78])
 box(x,y,42,78,'#725c49')
 for(let j=0;j<4;j++){
  const v=y+4+j*18
  r(x+2,v+13,38,3,'#d8a66b')
  for(let k=0;k<3;k++){
   const a=x+4+12*k
   box(a,v,11,13,cloth[(j+k)%4])
   r(a+3,v+2,5,2,white);r(a+4,v+6,3,3,ink)
  }
 }
}
tables.forEach(([x,y],i)=>{
 fixtures.push([x,y-23,144,82])
 r(x+4,y+5,145,56,'#718980')
 box(x,y,144,58,'#845844')
 box(x,y,144,48,'#e8b875')
 for(let j=5;j<140;j+=5)r(x+j,y+42,1,j%10?2:4,ink)
 box(x+9,y+5,124,35,cloth[i])
 // Paper garment markers
 for(let a of [x+30,x+62,x+94]){
  r(a,y+11,23,9,white);r(a+5,y+10,13,24,white)
  r(a+9,y+10,5,3,cloth[i]);r(a+7,y+30,9,1,'#cdad89')
 }
 box(x+5,y+3,13,39,'#e9ded1')
 r(x+8,y+6,3,32,'#fffcdf')
 box(x+54,y+46,36,13,ink)
 text(x+72,y+55,'0'+(i+1),gold)
})
function worker(x,y,shirt,skin,phase){
 r(x-10,y+13,21,3,'#536b68')
 for(let dx of [-7,2])box(x+dx,y+6,6,10,'#354d68')
 box(x-10,y-3,20,14,shirt)
 r(x-5,y,10,2,white);r(x-1,y,2,9,white)
 box(x-8,y-14,16,14,skin)
 r(x-9,y-14,18,5,ink);r(x-6,y-16,12,3,ink)
 for(let dx of [-4,3])r(x+dx,y-7,2,2,ink)
 r(x-10,y+6,4,5,skin);r(x+6,y+phase,4,5,skin)
}
c=screen
export function room(t){
 c.drawImage(backdrop,0,0)
 tables.forEach(([x,y],i)=>{
  const offset=Math.round(32*Math.sin(t/1250+i*2))
  const a=x+69+offset
  worker(a-6,y-8,['#478e8c','#e27852','#6784b8','#b27598'][i],i%2?'#bb754a':'#edab78',5)
  // Sliding cutter rail and motor
  box(a,y+1,8,41,'#99b0ac')
  const b=y+14+Math.round(8*Math.sin(t/380+i))
  box(a-5,b,18,16,'#456872')
  r(a-2,b+3,10,3,'#bed0c9');r(a,b+9,4,3,'#a9eb7d')
  r(a+3,b+16,2,4,ink)
 })
 worker(300,97,'#ed9336','#da8a56',4)
 box(304,98,9,12,'#b46939');r(306,101,5,7,white)
}
