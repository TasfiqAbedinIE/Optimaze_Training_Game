export const fixtures={X:'Wall',D:'Doorway',T:'Desk',C:'Chair',K:'Cabinet',B:'Bench',P:'Planter',L:'Locker'}
export const solid='wXTCKBPL'
export function floorPlan(hr,meters){
 const width=34,height=30,tiles=Array(width*height).fill('f')
 const line=(x,y,w,h,t='X')=>{
  for(let j=y;j<y+h;j++)tiles.fill(t,j*width+x,j*width+x+w)
 }
 line(0,0,width,1);line(0,height-1,width,1)
 line(0,0,1,height);line(width-1,0,1,height)
 line(16,29,2,1,'D')
 if(hr){
  line(9,1,1,12);line(1,13,9,1);line(5,13,2,1,'D')
  line(4,3,3,8,'T');line(2,6,1,1,'C');line(1,1,3,1,'K')
  line(22,1,1,22)
  for(const y of [2,9,17]){
   line(15,y+5,15,1)
   for(const x of [16,24]){
    line(x,y,5,2,'T');line(x+2,y+3,1,1,'C')
   }
  }
  for(const x of [2,31])line(x,27,1,1,'P')
 }
 return {format:1,width,height,meters,name:hr?'HR office':'Interior',tiles:tiles.join(''),props:[],assets:[],spawn:{x:16.5,y:28.5}}
}
export function detail(t,r,i){
 if(t==='w'){
  for(let j=0;j<3;j++)r(j===1?'#8de6ec':'#409acd',(i*3+j*7)%12,3+j*5,4,1)
 }else if(t==='f'||t==='b'){
  r(t==='f'?'#b0bbbe':'#965d43',0,0,16,1);r('#78685755',0,0,1,16)
  if(t==='b')r('#965d43',0,8,16,1)
 }else if(t==='X'){
  r('#203943',0,0,16,16);r('#577588',0,2,16,12);r('#a6c1ca',0,2,16,6)
 }else if(t==='D'){
  r('#195b50',0,0,16,16);r('#73ddac',2,1,12,14)
  for(let j=0;j<3;j++)r('#205c50',7-j*2,5+j*2,2+j*4,2)
 }else if(t==='P'){
  r('#964d31',3,7,10,8);r('#eb9d62',2,7,12,3)
  for(const [x,y,c] of [[1,3,'#246147'],[8,3,'#39844a'],[5,0,'#75ba52']])r(c,x,y,7,6)
 }else if(fixtures[t]){
  const chair=t==='C',metal=t==='L'||t==='K',a=chair?2:0
  r('#263e47',a,1,16-a*2,15);r(metal?'#71939a':chair?'#367b98':'#ad683e',a+1,2,14-a*2,12)
  r(metal?'#c3dcdd':chair?'#66b8cd':'#efb572',a+1,2,14-a*2,chair?8:10)
  if(metal)for(const y of [5,10])r('#385061',5,y,6,1)
  if(t==='B')for(const y of [5,9])r('#95542e',1,y,14,1)
 }
}
