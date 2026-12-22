import {passable} from './buildings.js'
import {atZone} from './zone-portals.js'
import {campusCanvas} from './terrain.js'

// Include the source building's return path, plus published forward links.
export function destinations(doc,stories){
 const root=doc.campus
 if(!root)return []
 const routes=[]
 function walk(campus,parent){
  const queue=[{...campus,trail:[],via:parent?'Exit':'',layout:campus.layout}]
  const seen=new Set()
  for(const item of queue){
   const {id,revision,layout,trail,via}=item
   const key=id+':'+revision
   if(!layout||seen.has(key)||trail.length>25)continue
   seen.add(key)
   if(id!==root.id)routes.push({key:parent+'/'+key,layout,via,route:{map:id,revision,name:layout.name,parent,trail}})
   else if(parent)continue
   for(const b of [...layout.buildings||[],...layout.zonePortals||[]]){
    const p=b.portal
    if(!p)continue
    queue.push({...p,layout:campus.destinations?.[p.id+':'+p.revision],trail:[...trail,b.id],via:[via,b.name||p.name].filter(Boolean).join(' → ')})
   }
  }
 }
 walk(root,'')
 for(const s of stories){
  if(s.code!==doc.code&&s.campus?.id!==root.id&&s.campus?.layout.buildings?.some(b=>b.portal?.id===root.id))
   walk(s.campus,s.code)
 }
 return routes
}
export function matchesRoute(r,parent,trail){
 return r&&r.parent===parent&&r.trail.length===trail.length&&r.trail.every((id,i)=>id===trail[i])
}
export function destinationFields({side,doc,n,stories,field,el,btn,refresh,local}){
 const routes=destinations(doc,stories)
 const r=n.remote
 const current=r&&routes.find(a=>a.route.map===r.map&&a.route.revision===r.revision&&matchesRoute(r,a.route.parent,a.route.trail))
 function choose(item,kind,id){
  const list=kind==='npc'?item.layout.characters:item.layout.buildings
  const target=kind==='zone'?null:list?.find(b=>b.id===id)||list?.[0]
  const label=target?.name||'Marked zone'
  n.remote={...item.route,kind,id:target?.id||'',label}
  n.target='map_remote'
  const title='Reach '+label
  if(!n.speaker||n.speaker===n.autoTitle||n.speaker==='Find HR Building')n.speaker=n.autoTitle=title
  if(!n.text||n.text===n.autoText||n.text==='Walk to the building and enter at the door.')
   n.text=n.autoText='Travel to '+item.route.name+' and reach '+label+'.'
  n.choices[0].answer=title
  refresh()
 }
 if(doc.campus)field(side,'Destination map',current?.key||(r?'missing':''),value=>{
  if(!value){delete n.remote;local();return}
  const item=routes.find(a=>a.key===value)
  if(item)choose(item,item.layout.buildings?.length?'building':item.layout.characters?.length?'npc':'zone')
 },[['','Current map · '+doc.campus.layout.name],...(r&&!current?[['missing','Link changed · choose again']]:[]),
 ...routes.map(a=>[a.key,a.layout.name+' · v'+a.route.revision+(a.route.parent?' via '+a.route.parent:'')])])
 if(!r)return false
 if(!current){el(side,'p','The published link changed. Select a reachable map again.');return true}
 const d=current.layout
 el(side,'p','Via '+current.via)
 const kinds=[['zone','Walk into a zone']]
 if(d.buildings?.length)kinds.unshift(['building','Building entrance'])
 if(d.characters?.length)kinds.unshift(['npc','Permanent character'])
 field(side,'Destination type',r.kind,k=>choose(current,k),kinds)
 if(r.kind!=='zone'){
  const list=r.kind==='npc'?d.characters:d.buildings
  field(side,'Mission target',r.id,id=>choose(current,r.kind,id),list.map(b=>[b.id,b.name]))
  el(side,'small','Approach the target and press E.')
 }else{
  const status=el(side,'p',Number.isInteger(r.x)?'Selected tile · '+r.x+', '+r.y:'Click a walkable tile to mark the destination.')
  const canvas=el(side,'canvas')
  canvas.setAttribute('aria-label','Choose destination tile')
  canvas.style.cssText='width:100%;height:auto;cursor:crosshair;border-radius:6px'
  const back=campusCanvas(d,draw)
  canvas.width=back.width;canvas.height=back.height
  function draw(){
   const ctx=canvas.getContext('2d')
   ctx.drawImage(back,0,0)
   if(!Number.isInteger(r.x))return
   ctx.strokeStyle='#142f31';ctx.lineWidth=6;ctx.strokeRect(r.x*16,r.y*16,16,16)
   ctx.strokeStyle='#ffde68';ctx.lineWidth=3;ctx.strokeRect(r.x*16,r.y*16,16,16)
  }
  draw()
  canvas.onclick=e=>{
   const rect=canvas.getBoundingClientRect()
   const x=Math.floor((e.clientX-rect.left)*d.width/rect.width),y=Math.floor((e.clientY-rect.top)*d.height/rect.height)
   if(!passable(d,x+.5,y+.5)||atZone(d,x+.5,y+.5)){status.textContent='Choose open ground away from portals.';return}
   Object.assign(r,{x,y});refresh()
  }
 }
 return true
}
