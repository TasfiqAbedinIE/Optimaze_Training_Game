// Pixel units match the map's 16 px tiles. The lower centre is the placement anchor.
export const garden={
 blossom:'Cherry blossom',pine:'Pine tree',citrus:'Orange tree',palm:'Palm tree',
 hedge:'Trimmed hedge',topiary:'Potted topiary',roses:'Rose bush',sunflowers:'Sunflowers',
 tulips:'Tulip box',cactus:'Potted cactus',pond:'Lily pond',fountain:'Garden fountain',
 birdbath:'Bird bath',arbor:'Rose arch',barrow:'Wheelbarrow',watering:'Watering can'
}
export const office={
 workstation:'Computer desk',executive:'Executive desk',conference:'Meeting table',reception:'Reception counter',
 swivel:'Swivel chair',visitor:'Visitor chair',sofa:'Office sofa',armchair:'Armchair',
 bookshelf:'Bookcase',files:'Filing drawers',cupboard:'Tall cupboard',credenza:'Sideboard',
 whiteboard:'Whiteboard',noticeboard:'Notice board',copier:'Photocopier',cooler:'Water dispenser'
}
const ink='#20383c',leaf='#429659',lime='#9cda61',fir='#236653',wood='#bc7348',oak='#efb86e',bark='#814635'
const red='#e55350',pink='#ff99ab',cream='#fff4d3',gold='#ffc84a',blue='#50b9d3',ice='#a7eef1'
const slate='#557182',grey='#93acb2',silver='#d4e0db',teal='#287779',mint='#59b5a6'
export function itemArt(sprite){
 const art={}
 function make(id,w,h,draw){
  art[id]=sprite(w,h,r=>{
   const box=(x,y,a,b,c,hi)=>{
    r(ink,x,y,a,b);r(c,x+1,y+1,a-2,b-2)
    if(hi)r(hi,x+1,y+1,a-2,Math.max(1,Math.floor(b/3)))
   }
   const oval=(x,y,a,b,c)=>{
    for(let j=0;j<b;j++){
     const dx=Math.floor(a/2*(1-Math.sqrt(1-((2*j+1-b)/b)**2)))
     r(c,x+dx,y+j,a-2*dx,1)
    }
   }
   const ball=(x,y,s,c=leaf,hi=lime,dark=fir)=>{
    oval(x,y,s,s,ink);oval(x+1,y+1,s-2,s-2,dark)
    oval(x+1,y+1,s-3,s-4,c);oval(x+2,y+2,Math.floor(s*.52),Math.floor(s*.3),hi)
   }
   const flower=(x,y,c)=>{
    r(c,x-2,y-1,5,3);r(c,x-1,y-2,3,5);r(gold,x,y,1,1)
   }
   const pot=(x,y)=>{box(x+1,y+2,10,7,bark,wood);box(x,y,12,4,wood,oak);r(wood,x+3,y+5,3,3)}
   const legs=(x,y,a,b)=>{for(const i of [x,x+a-3])box(i,y,3,b,slate)}
   const drawer=(x,y,a,b,c=grey)=>{box(x,y,a,b,c,silver);r(ink,x+Math.floor(a/2)-2,y+2,4,1)}
   oval(0,h-4,w,4,'#122e3852')
   draw({r,box,oval,ball,flower,pot,legs,drawer})
  })
 }
 for(const id of ['blossom','citrus'])make(id,30,34,({r,box,ball,oval})=>{
  const cherry=id==='blossom'
  box(12,14,6,19,bark);r(wood,13,19,2,12)
  for(let i=0;i<6;i++){r(bark,7+i,18+i,4,3);r(bark,19-i,17+i,4,3)}
  for(const [x,y,s] of [[0,9,14],[15,8,15],[7,0,17],[8,11,14]]){
   if(cherry)ball(x,y,s,pink,'#ffe2dc','#c85877')
   else ball(x,y,s)
  }
  for(const [x,y] of [[5,14],[11,7],[20,8],[15,19],[24,15],[10,18]]){
   oval(x-1,y-1,4,4,cherry?'#fff0d6':'#ff8f26');r(cherry?'#ff6784':gold,x,y-1,2,2)
  }
 })
 make('pine',24,36,({box,r})=>{
  box(9,24,6,11,wood)
  for(const [y,n] of [[15,6],[8,5],[1,4]]){
   for(let i=0;i<n;i++){
    const a=2+i*2
    r(ink,12-a,y+i*2,a*2,5);r(fir,13-a,y+i*2+1,a*2-2,3)
    r(i%2?leaf:'#57af76',13-a,y+i*2+1,a-1,2)
   }
  }
 })
 make('palm',32,34,({r,box,oval})=>{
  for(let i=0;i<6;i++)box(14-Math.floor(i/2),28-i*4,6,6,wood,oak)
  for(const dir of [-1,1])for(const k of [0,1,2])for(let i=0;i<7;i++){
   const x=14+dir*(k===2?i:2*i),y=Math.round(10-Math.sin(i*.52)*(k===0?8:4)+i*(k===2?1.5:k*.6))
   r(ink,x,y,4,5);r(k===0?lime:leaf,x,y+1,4,2);r(fir,x+1,y+3,2,1)
  }
  oval(13,11,5,5,bark);oval(17,12,4,4,wood)
 })
 make('hedge',32,16,({r,box})=>{
  box(0,1,32,13,fir,leaf);r(lime,2,2,28,2)
  for(let i=0;i<7;i++){r(leaf,2+i*4,6+i%3,3,3);r(lime,3+i*4,5+i%3,2,1)}
 })
 make('topiary',18,31,({box,pot,ball})=>{pot(3,21);box(7,12,4,10,wood);ball(0,0,18)})
 make('roses',24,18,({ball,flower})=>{
  ball(0,6,11);ball(10,4,14);ball(4,0,13)
  for(const [x,y] of [[4,10],[9,5],[12,12],[18,8],[19,14]])flower(x,y,red)
 })
 make('sunflowers',24,26,({r,oval,flower})=>{
  for(const [x,y] of [[5,11],[12,5],[19,13]]){
   r(fir,x-1,y,2,24-y);oval(x-4,y+5,4,3,leaf);oval(x,y+7,4,3,lime)
   oval(x-5,y-5,10,10,'#e38924');oval(x-4,y-4,8,8,gold);flower(x,y,bark)
  }
 })
 make('tulips',26,17,({r,box})=>{
  for(let i=0;i<5;i++){
   const x=3+i*5,y=1+i%2*2
   r(fir,x,y+3,2,8);r(leaf,x-2,7,3,2);r([red,gold,pink][i%3],x-1,y,4,4);r(cream,x,y,1,2)
  }
  box(1,10,24,6,wood,oak);r(bark,12,11,2,4)
 })
 make('cactus',19,25,({box,r,pot,flower})=>{
  box(1,6,5,8,leaf);box(13,4,5,9,leaf);r(fir,3,11,13,4)
  box(6,2,7,16,leaf);r(lime,8,4,1,12);flower(10,3,pink);pot(3,15)
 })
 make('pond',38,23,({oval,r,flower})=>{
  oval(0,0,38,22,slate);oval(1,1,36,19,grey);oval(3,3,32,16,teal);oval(4,5,30,13,blue)
  for(const [x,y] of [[6,7],[22,12],[11,13]]){oval(x,y,8,5,leaf);r(lime,x+2,y,4,1);r(blue,x+5,y+2,3,1)}
  flower(25,12,pink);r(ice,17,8,9,1);r(ice,13,10,5,1)
 })
 for(const id of ['fountain','birdbath'])make(id,30,27,({oval,box,r})=>{
  const water=id==='fountain'
  oval(water?0:7,17,water?30:16,9,slate);oval(water?1:8,16,water?28:14,8,silver)
  if(water)oval(3,17,24,6,blue)
  box(12,10,6,11,grey,silver);oval(5,7,20,8,slate);oval(5,6,20,7,silver);oval(7,7,16,4,blue)
  if(water){
   for(const x of [8,20]){r(ice,x,11,2,9);r(cream,x-1,19,4,1)}
   r(ice,14,1,2,9);r(blue,11,2,8,2);r(ice,10,4,2,2);r(ice,18,4,2,2)
  }else{oval(7,4,7,5,bark);oval(11,1,5,5,wood);r(gold,15,3,3,1);r(ink,14,2,1,1)}
 })
 make('arbor',32,32,({box,flower,r,ball})=>{
  for(const x of [2,25]){
   box(x,5,5,26,wood,oak)
   for(let i=0;i<5;i++){r(leaf,x+i%2*3,9+4*i,3,6);if(i%2)flower(x+2,10+i*4,pink)}
  }
  box(1,4,30,5,wood,oak)
  for(let i=0;i<5;i++){ball(i*6,Math.abs(i-2)*2,8);flower(4+i*6,4+Math.abs(i-2)*2,red)}
 })
 make('barrow',28,18,({r,box,ball})=>{
  ball(1,9,8,slate,silver,ink);r(ink,16,10,3,6);box(15,5,13,4,wood)
  box(4,5,16,7,'#b43832',red);box(2,3,19,4,bark,wood);r(oak,6,7,11,1)
 })
 make('watering',24,17,({box,r})=>{
  box(10,0,10,9,mint);box(17,6,7,8,teal);r(cream,19,8,3,4)
  for(let i=0;i<5;i++)r(teal,i*2,4+i*2,4,3)
  box(0,2,5,5,grey);box(8,5,11,11,teal,mint);r(mint,10,9,2,5)
 })
 make('workstation',32,24,({box,r,legs})=>{
  legs(2,13,28,10);box(0,10,32,8,wood,oak)
  box(5,0,17,11,slate);r(blue,7,2,13,7);r(ice,8,3,7,1);r(ice,8,5,4,1)
  r(ink,12,10,3,3);r(ink,9,12,9,1);r(cream,7,14,13,2);r(slate,22,14,2,2)
  box(25,5,5,9,slate);r(lime,27,11,1,1)
 })
 make('executive',36,20,({box,r,drawer})=>{
  box(2,8,32,10,bark);box(0,3,36,8,wood,oak)
  r(teal,11,5,14,4);r(cream,13,5,6,3);r(ink,21,6,3,1);box(28,1,5,6,slate)
  for(const x of [2,24])for(const y of [10,14])drawer(x,y,10,5,wood)
 })
 make('conference',42,26,({box,r,oval})=>{
  for(const y of [0,19])for(const x of [7,17,27])box(x,y,8,7,teal,mint)
  for(const x of [0,35])box(x,8,7,10,teal,mint)
  box(4,5,34,16,bark);box(4,4,34,15,wood,oak);r(oak,6,10,30,6)
  for(const x of [9,28])for(const y of [6,13])r(cream,x,y,5,3)
  oval(18,8,6,6,teal);oval(19,8,4,4,mint)
 })
 make('reception',38,22,({box,r})=>{
  box(9,1,15,10,slate);r(grey,11,3,11,1);box(27,5,6,5,cream)
  box(1,10,36,11,teal,mint);box(0,8,38,6,wood,oak)
  for(const x of [4,32])r(mint,x,14,2,6)
  r(gold,13,15,12,3);r(bark,15,16,8,1)
 })
 make('swivel',18,24,({box,r})=>{
  r(ink,7,13,4,8);r(ink,2,20,14,2)
  for(const x of [2,8,14])r(slate,x,21,2,3)
  box(3,0,12,13,slate,grey);r('#34465b',5,5,8,5)
  box(1,11,16,6,slate,grey);for(const x of [0,15])box(x,8,3,6,ink)
 })
 make('visitor',16,20,({box,legs,r})=>{
  legs(1,9,14,10);box(1,1,14,8,wood,oak);box(0,10,16,6,teal,mint);r(oak,4,5,8,1)
 })
 for(const [id,seats,c,hi] of [['sofa',3,teal,mint],['armchair',1,'#a64443','#e47656']]){
  const w=seats*11+9
  make(id,w,21,({legs,box,r})=>{
   legs(3,15,w-6,5);box(2,1,w-4,17,c,hi)
   for(let i=0;i<seats;i++){
    const x=4+i*11
    r(hi,x+2,4,7,4);box(x,10,12,7,c,hi)
   }
   for(const x of [0,w-5])box(x,8,5,10,c,hi)
  })
 }
 make('bookshelf',24,31,({box,r})=>{
  box(0,0,24,30,bark,oak)
  for(let j=0;j<3;j++){
   const y=3+j*9
   r(ink,2,y,20,7)
   for(let i=0;i<6;i++){
    const h=4+(i+j)%3,x=3+i*3
    r([red,gold,blue,cream,mint][(i+j*2)%5],x,y+7-h,2,h);r(cream,x,y+5,2,1)
   }
   r(wood,2,y+7,20,1)
  }
 })
 make('files',17,25,({box,drawer,r})=>{
  box(0,0,17,24,slate,grey)
  for(let i=0;i<3;i++){drawer(1,2+i*7,15,8);r(cream,6,6+i*7,5,2)}
 })
 make('cupboard',24,32,({box,r})=>{
  box(0,0,24,31,bark,oak)
  for(const x of [1,12]){box(x,3,11,26,wood,oak);r(bark,x+2,5,7,7);r(slate,x+3,6,5,5)}
  for(const x of [9,14])r(gold,x,15,1,5)
 })
 make('credenza',32,17,({box,r,drawer})=>{
  box(1,4,30,12,bark);box(0,2,32,5,wood,oak)
  for(const x of [2,20]){box(x,6,10,9,wood);r(gold,x+3,8,4,1)}
  for(const y of [6,10])drawer(12,y,8,5,wood)
  r(teal,5,0,8,3);r(cream,6,1,7,1)
 })
 make('whiteboard',33,25,({box,legs,r})=>{
  legs(4,14,25,10);box(0,0,33,19,silver);r('#fffef0',2,2,29,14)
  for(let i=0;i<3;i++){r([mint,blue,red][i],5+i*4,10-3*i,3,4+3*i);r(slate,19,5+3*i,9-i*2,1)}
  r(ink,9,18,18,2);r(red,12,17,5,1)
 })
 make('noticeboard',29,21,({box,r})=>{
  box(0,0,29,20,wood);r('#db9e60',2,2,25,16)
  for(const [x,y,w,h,c] of [[3,4,7,10,cream],[12,3,6,6,gold],[19,5,7,11,ice],[10,11,8,6,cream]]){
   r(bark,x+1,y+1,w,h);r(c,x,y,w,h);r(red,x+3,y,1,2);r(grey,x+1,y+3,w-2,1)
  }
 })
 make('copier',23,24,({box,r,drawer})=>{
  box(2,3,19,20,grey,silver);box(4,0,14,5,silver);box(0,5,23,5,slate,grey)
  r(blue,14,6,5,2);r(lime,20,7,1,1);r(ink,4,10,14,4);r(cream,6,12,10,2)
  for(const y of [14,18])drawer(3,y,17,5,silver)
 })
 make('cooler',15,29,({box,r})=>{
  box(2,1,11,10,blue,ice);r(ice,4,4,2,5);box(4,10,7,4,blue)
  box(0,12,15,16,silver,cream);r(slate,3,15,9,8)
  r(red,4,15,2,3);r(blue,9,15,2,3);r(cream,6,19,3,3);r(grey,3,24,9,1)
 })
 return art
}
