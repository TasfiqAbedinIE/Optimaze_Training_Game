// Paths contain placement IDs only. Resolve them against the current published graph.
export function pathMap(campus,trail){
 let layout=campus?.layout,portal=campus
 for(const id of trail){
  const leg=layout?.buildings?.find(b=>b.id===id)||layout?.zonePortals?.find(z=>z.id===id)
  portal=leg?.portal
  if(!portal)return
  layout=campus.destinations?.[portal.id+':'+portal.revision]
  if(!layout)return
 }
 return layout&&{layout,portal}
}
export function parentRoute(story,target,known){
 const campus=story?.campus
 if(!campus||campus.id===target)return null
 if(known){
  if(!Array.isArray(known.trail)||known.trail.length>24)return null
  const layout=pathMap(campus,known.trail)?.layout
  const door=layout?.buildings?.find(b=>b.id===known.door&&b.portal?.id===target)
  return door?{story,trail:known.trail,door}:null
 }
 const queue=[{layout:campus.layout,trail:[]}],seen=new Set()
 for(const {layout,trail} of queue){
  if(!layout||seen.has(layout)||trail.length>24)continue
  seen.add(layout)
  const door=layout.buildings?.find(b=>b.portal?.id===target)
  if(door)return {story,trail,door}
  for(const b of [...layout.buildings||[],...layout.zonePortals||[]]){
   const p=b.portal
   if(!p||p.exit||p.id===target)continue
   const next=campus.destinations?.[p.id+':'+p.revision]
   if(next)queue.push({layout:next,trail:[...trail,b.id]})
  }
 }
 return null
}
export function ancestorTrail(campus,trail,portal){
 for(let i=trail.length-1;i>=0;i--){
  const prefix=trail.slice(0,i),at=pathMap(campus,prefix)?.portal
  if(at?.id===portal.id&&at.revision===portal.revision)return prefix
 }
}
