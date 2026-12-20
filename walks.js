// Path coordinates are world pixels, in the same space as character markers.
export function waypoints(actor){
 const points=[actor,...actor.walk.points]
 return actor.walk.mode==='loop'?[...points,actor]:[...points,...points.slice(0,-1).reverse()]
}
export function walkIssue(actor,clear){
 if(!actor.walk)return
 let from=actor
 for(const to of waypoints(actor).slice(1)){
  const dx=to.x-from.x,dy=to.y-from.y,steps=Math.ceil(Math.hypot(dx,dy))
  if(!steps)return 'Choose a different point for '+actor.name+'.'
  for(let i=0;i<=steps;i++){
   if(!clear(Math.round(from.x+dx*i/steps),Math.round(from.y+dy*i/steps)))
    return actor.name+' needs a clear path. Add a waypoint around the obstacle.'
  }
  from=to
 }
}
export function walkFrame(actor,elapsed){
 if(!actor.walk)return actor
 const points=waypoints(actor),pause=actor.walk.pause*1000
 const times=points.slice(1).map((p,i)=>1000*Math.hypot(p.x-points[i].x,p.y-points[i].y)/actor.walk.speed)
 let t=elapsed%times.reduce((sum,v)=>sum+pause+v,0)
 for(const [i,time] of times.entries()){
  const a=points[i],b=points[i+1]
  if(t<pause+time){
   const progress=Math.max(0,t-pause)/time
   return {...actor,x:Math.round(a.x+(b.x-a.x)*progress),y:Math.round(a.y+(b.y-a.y)*progress),
    stride:t<pause?0:Math.sin(t/90)>0?1:-1,facing:Math.sign(b.x-a.x)}
  }
  t-=time+pause
 }
 return actor
}

export function walkPanel(parent,actor,action,change,pick,preview,playing){
 const box=document.createElement('div')
 box.className='walkPanel'
 parent.append(box)
 const title=document.createElement('b');title.textContent='Animation builder';box.append(title)
 const route=actor.walk
 if(!route){
  action(box,'+ Walking path',pick)
  return
 }
 function select(label,values,key){
  const l=document.createElement('label'),s=document.createElement('select')
  l.textContent=label
  for(const [v,text] of values)s.add(new Option(text,v))
  s.value=route[key]
  s.onchange=()=>change({...route,[key]:key==='mode'?s.value:Number(s.value)})
  l.append(s);box.append(l)
 }
 select('Movement',[['back','Back and forth'],['loop','Loop to start']],'mode')
 select('Walking speed',[[16,'Slow'],[32,'Normal'],[48,'Brisk'],[64,'Fast']],'speed')
 select('Pause at each point',[0,1,2,3,5,10].map(v=>[v,v+' seconds']),'pause')
 const text=document.createElement('p')
 text.textContent='Start → '+route.points.map((_,i)=>i+1).join(' → ')+(route.mode==='loop'?' → Start':' → Retrace')
 box.append(text)
 if(route.points.length<12)action(box,'+ Waypoint',pick)
 action(box,'Undo last point',()=>change(route.points.length===1?null:{...route,points:route.points.slice(0,-1)}))
 action(box,playing?'Stop preview':'Preview walk',preview)
 action(box,'Remove path',()=>change(null))
}
