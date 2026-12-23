import {parentRoute,pathMap,ancestorTrail} from './return-routes.js'
import {matchesRoute} from './cross-map.js'
import {sequenceScene} from './sequence-editor.js'
import {crossing,manualExit} from './zone-portals.js'
import {walkFrame,walkIssue} from './walks.js'
import {responseForm} from './responses.js'
import {inspectMachine} from './equipment.js'
import {cameraSize,offset} from './camera.js'
import {room,walkable} from './cutting.js'
import * as base from './map.js'
import {campus,closeToBuilding} from './buildings.js'
import {campusCanvas} from './terrain.js'
import {directions} from './directions.js'
import {blockedReason,objectives,ruleAt,targetName} from './interactions.js'
const $=s=>document.querySelector(s),dialog=$('dialog'),body=$('#body')
import {attributes,places as classic,available,countdown,gameClock,visibleEntities,destination,entityTypes} from './story.js'
import {openEditor} from './editor.js'
let task
import {toolbox} from "./tools.js"
let user,x=32,y=304,path=[],near=-1,keys=new Set(),busy=false,inside=false
let discovered=new Set(),guide=-1
let markers=[],nearMarker=null,occupied=new Set()
const canvas=$('canvas')
const world=$('#world'),view=$('section'),enter=$('#enter')
let {doors,sites,clear,route,guides}=base
let places=classic,width=600,height=360,spawn=[32,304],labels=[],background=null,renderNeeded=true
const campusKey=doc=>doc?.campus?doc.campus.id+'-'+doc.campus.revision:''
// A module can start on a linked map without creating an interior trail.
let parentMap=null,outside=false
const mapStory=()=>outside?parentMap.story:task
function positionId(email,saved){
 const key=campusKey(saved.story)
 return 'optimizar-position-'+email+'-'+(saved.runId||saved.startedAt)+(key?'-'+key:'')
}
async function findParent(doc,ticket,previous,remembered){
 const id=doc.campus?.id
 if(!id)return null
 if(previous?.campus?.id===id&&parentMap)return parentMap
 if(previous){
  const root=mapStory(),trail=Array.isArray(inside)?inside:[]
  const actual=parentRoute(root,id,{trail,door:activeLayout?.buildings?.[near]?.id})
  if(actual)return actual
 }
 const checked=new Set([doc.code])
 async function from(code){
  if(!code||checked.has(code))return null
  checked.add(code)
  const story=previous?.code===code?previous:await storyRPC('play',{code},ticket)
  return (remembered?.code===code&&parentRoute(story,id,remembered))||parentRoute(story,id)
 }
 if(remembered&&/^D[1-9]\d*M[1-9]\d*$/.test(remembered.code)){
  const saved=await from(remembered.code)
  if(saved)return saved
 }
 const direct=await from(previous?.code)||await from(doc.startEvent?.after)
 if(direct||doc.code==='D1M1')return direct
 const {played=[]}=await storyRPC('history',{},ticket)
 for(const entry of played.slice().reverse()){
  const parent=await from(entry.code)
  if(parent)return parent
 }
 return null
}
function remoteHere(){
 const r=mission()?.remote
 if(!matchesRoute(r,outside?parentMap?.story.code:'',inside||[]))return
 const campus=mapStory()?.campus
 const dest=inside?campus?.destinations?.[r.map+':'+r.revision]:campus?.layout
 if(dest!==activeLayout||!inside&&(campus.id!==r.map||campus.revision!==r.revision))return
 return r
}
function remoteZone(){
 const r=remoteHere()
 if(r?.kind==='zone'&&Math.floor(x/16)===r.x&&Math.floor(y/16)===r.y)
  return completeTarget(mission(),'map_remote')
}
async function prepareMissionParent(){
 const code=state.outcome?.status==='active'&&task.nodes.find(n=>n.id===state.outcome.node)?.remote?.parent
 if(!code||parentMap?.story.code===code)return
 const story=await storyRPC('play',{code})
 const door=story.campus?.layout.buildings?.find(b=>b.portal?.id===task.campus.id)
 if(door)parentMap={story,door,trail:[]}
}
function returnPoint(){
 const arrival=parentMap?.door.portal.arrival
 if(arrival&&clear(arrival.x*16,arrival.y*16))return [arrival.x*16,arrival.y*16]
 return spawn
}
function crossPortal(toParent){
 outside=toParent
 if(toParent)travel(parentMap.trail,null,parentMap.door.id)
 else{setCampus();switchRoom(false,false,returnPoint())}
 savePosition()
}
let activeLayout,staff=[],walkTime=0,animated=false
// Optional handoff for module placements of the same library character on the same campus.
function carriedActor(e){
 const point=e.continuePosition&&e.profileId&&carriedPositions[e.profileId]
 if(!point||!clear(point.x,point.y))return e
 const placed={...e,...point}
 return walkIssue(placed,clear)?e:placed
}
let carriedPositions={}
function refreshActors(){
 const people=visibleEntities(task,mission()?.id)
 const permanent=[...activeLayout?.characters||[],...activeLayout?.signs||[]]
 animated=false
 const place=e=>{
  if(!e.walk||walkIssue(e,clear))return e
  animated=true
  return {...walkFrame(e,walkTime),_source:e}
 }
 staff=permanent.map(place)
 markers=inside||outside?[]:people.map(carriedActor).map(place)
}
function track(){
 view.scrollLeft=-offset(x/width*world.clientWidth,view.clientWidth,world.clientWidth,-view.scrollLeft,activeLayout?.camera)
 view.scrollTop=-offset(y/height*world.clientHeight,view.clientHeight,world.clientHeight,-view.scrollTop,activeLayout?.camera)
}
function resizeCamera(){
 const [w,h]=cameraSize(view.clientWidth,view.clientHeight,width,height,activeLayout?.camera)
 world.style.width=w+'px';world.style.height=h+'px'
 track()
}
new ResizeObserver(resizeCamera).observe(view)
const full=$('#fullscreen')
full.hidden=!document.fullscreenEnabled
full.onclick=async()=>{
 try{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
 }catch{alert('Full screen is unavailable in this browser.')}
}
document.addEventListener('fullscreenchange',()=>{
 full.title=document.fullscreenElement?'Exit full screen':'Enter full screen'
 full.setAttribute('aria-label',full.title)
 resizeCamera()
})
let activeZone
const resumeMission=document.createElement('button')
resumeMission.textContent='Return to mission'
resumeMission.hidden=true
$('#inventory').after(resumeMission)
resumeMission.onclick=()=>{
 if(!busy&&activeZone&&!activeZone.twoWay){travel([]);savePosition()}
}
function setCampus(layout=task.campus?.layout){
 activeZone=null;resumeMission.hidden=true
 activeLayout=layout
 ;({doors,sites,clear,route,guides,places=classic,width=600,height=360,spawn=[32,304]}=layout?campus(layout):base)
 canvas.width=width;canvas.height=height
 resizeCamera()
 background=layout?campusCanvas(layout,()=>{renderNeeded=true}):null
 renderNeeded=true
 for(const label of labels)label.remove()
 labels=places.map((id,i)=>{
  const el=document.createElement('button')
  const [u,v,w,h,side]=sites[i]
  el.hidden=true
  el.textContent=layout?.buildings?.[i]?.name||targetName(mapStory(),id)
  el.onclick=()=>{if(!mission())inside?go(...doors[i]):visit(i)}
  el.style.left=(u+w/2)*100/width+'%'
  el.style.top=(v+(layout?h/2:side==='south'?(h-32)/2:h*.16))*100/height+'%'
  if(layout){el.style.maxWidth=w*2+'px';el.style.overflow='hidden';el.style.textOverflow='ellipsis'}
  world.append(el);return el
 })
}
function hasReturnExit(){
 if(!activeLayout?.zonePortals?.some(z=>z.portal.exit))return false
 const parent=inside?pathMap(mapStory().campus,inside.slice(0,-1)):parentMap&&pathMap(parentMap.story.campus,parentMap.trail)
 return !!parent&&activeLayout.zonePortals.some(z=>z.portal.exit&&z.portal.id===parent.portal.id)
}
function drawCustom(){
 const ctx=canvas.getContext('2d')
 ctx.drawImage(background,0,0)
 base.drawEntities(ctx,staff)
 if(!inside)base.drawEntities(ctx,markers)
 const remote=remoteHere()
 if(remote?.kind==='zone'){
  ctx.fillStyle='#ffd34b88';ctx.fillRect(remote.x*16,remote.y*16,16,16)
  ctx.strokeStyle='#ffdb5b';ctx.lineWidth=2;ctx.strokeRect(remote.x*16,remote.y*16,16,16)
 }
 if((activeZone?activeZone.twoWay:inside||parentMap&&!outside)&&!hasReturnExit()){
  const [a,b]=inside?spawn:returnPoint()
  ctx.fillStyle='#15514d';ctx.fillRect(a-16,b-8,32,16)
  ctx.fillStyle='#ffde80';ctx.font='bold 10px monospace';ctx.textAlign='center'
  ctx.fillText(activeZone?'BACK':'EXIT',a,b+3)
 }
}
import {arrival} from './arrival.js'
import './arrival.css'
const scene=document.createElement('div')
scene.id='arrival'
scene.hidden=true
scene.innerHTML='<div class="road"><canvas height="288" aria-label="Staff bus and new recruits at the factory security checkpoint"></canvas><button id="skip">Skip intro ›</button></div><div id="chat" class="locked" aria-live="polite"></div>'
dialog.before(scene)
const chat=$('#chat')
let animation,previous=''
$('#skip').onclick=()=>animation.finish()
function leaveScene(){
 scene.hidden=true
 dialog.append(body)
 previous=''
 animation=null
}
function conversation(){
 dialog.close()
 if(scene.hidden){
  scene.hidden=false
  animation=arrival(scene.querySelector('canvas'),base.wear(user.outfit))
  if(state.outcome)animation.finish()
  chat.hidden=true
  $('#skip').hidden=false
  chat.append(body)
 }
 body.innerHTML='<small></small><div class="last"></div><article><h2></h2><p></p></article><div class="answers"></div><footer></footer>'
 if(previous){
  const line=document.createElement('span')
  line.textContent=previous
  body.querySelector('.last').append(line)
 }
 chat.scrollTop=0
}

function go(a,b){
 keys.clear()
 path=route(x,y,a,b,inside&&!background?walkable:clear)
 updateEntrance()
}
// Resolve only immutable maps included in the assigned story. Save door IDs, never client layouts.
function resolveTrip(trail){
 let layout=mapStory().campus?.layout,arrival,zone
 for(const id of trail){
  zone=layout?.zonePortals?.find(item=>item.id===id)
  const b=zone||layout?.buildings?.find(item=>item.id===id)
  if(!b)return
  const p=b.portal
  layout=p?mapStory().campus.destinations?.[p.id+':'+p.revision]:b.interior
  if(!layout)return
  arrival=p?.arrival||layout.spawn
 }
 return {layout,arrival,zone}
}
function travel(trail,point,returnDoor){
 const trip=resolveTrip(trail)
 if(!trip)return false
 setCampus(trip.layout)
 activeZone=trip.zone?.portal
 resumeMission.hidden=!activeZone||activeZone.twoWay
 if(trip.arrival)spawn=[trip.arrival.x*16,trip.arrival.y*16]
 const at=returnDoor?doors[places.indexOf(returnDoor)]:point&&clear(...point)?point:spawn
 switchRoom(trail.length?trail:false,false,at)
 canvas.setAttribute('aria-label',trip.layout.name)
 return true
}
function switchRoom(value,gate=false,point){
 inside=value
 refreshActors()
 keys.clear();path=[]
 ;[x,y]=point??(inside?[300,280]:gate?spawn:[158,238])
 refreshLabels()
 near=guide=-1;nearMarker=null;occupied.clear();enter.hidden=true
 canvas.setAttribute('aria-label',inside?'Cutting floor':mapStory().campus?.layout.name||'Garment factory campus')
 track()
 updateEntrance()
 rememberPosition()
 if(!busy&&!dialog.open&&!sequence&&mission()?.remote?.kind==='zone')remoteZone()
}
function refreshLabels(){
 const names=activeLayout?.buildingNames
 labels.forEach((el,i)=>el.hidden=names==='hidden'||(inside&&!names)||names!=='always'&&!discovered.has(discoveryKey(i)))
 const count=places.filter((_,i)=>discovered.has(discoveryKey(i))).length
 $('#xp').textContent=user&&!inside&&names!=='hidden'&&names!=='always'&&(mission()||passed())?count+'/'+places.length+' found':''
}
function discoveryKey(i){
 if(!inside&&!outside)return places[i]
 return JSON.stringify([outside?parentMap.story.campus.id:'',inside,places[i]])
}
function discover(i){
 const id=discoveryKey(i)
 if(discovered.has(id)||['always','hidden'].includes(activeLayout?.buildingNames))return
 discovered.add(id)
 refreshLabels()
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  labels[i].animate([{background:'#ffcf62',color:'#183934'},{background:'#223839',color:'#fff6d7'}],1600)
 savePosition()
}
function completeTarget(q,building){
 keys.clear();path=[]
 const reason=blockedReason(q,building,state)
 if(reason)return feedback('Not ready yet',reason)
 const final=q.target===building
 return run(async()=>{
  const destination=final&&q.remote?remoteHere():undefined
  if(final&&q.remote&&!destination)return
  await change(final?'enter':'interact',{module:task.code,node:q.id,revision:task.revision,building,destination,x,y,choice:q.choices[0].id})
  if(final||state.outcome?.status==='failed')return presentOutcome()
  updateInventory()
  const rule=ruleAt(q,building)
  feedback(rule.label,rule.give?'In inventory · '+rule.give:'Objective complete.')
 })
}
function feedback(title,text){
 show('<h2></h2><p></p>')
 $('#body h2').textContent=title
 $('#body p').textContent=text
 button('Back to campus',()=>dialog.close())
}
function canReplay(){
 return passed()&&task.startEvent?.repeat&&task.revision===state.outcome.revision
}
function activate(e,replay=false){
 keys.clear();path=[]
 return run(async()=>{
  await change(replay?'replay':'activate',{module:task.code,revision:task.revision,kind:e.type,target:e.id})
  if(state.outcome?.status==='failed')return report()
  gate()
 })
}
function explore(code,arrival){
 keys.clear();path=[]
 return run(async()=>{
  await change('explore',{code})
  if(arrival&&background&&clear(arrival.x*16,arrival.y*16))switchRoom(false,false,[arrival.x*16,arrival.y*16])
  gate()
 })
}
async function activity(e,topic){
 const saved=await storyRPC(topic?'topic':'inspect',{
  module:task.code,revision:task.revision,runId:state.runId??state.startedAt,
  entity:e.id,question:topic?.question,index:topic?e.topics.indexOf(topic):undefined,
  trail:Array.isArray(inside)?inside:[],outside,parent:outside?parentMap.story.code:undefined
 })
 if(!saved.saved)throw Error('Update the game database to enable interaction attributes.')
 if(saved.outcome){
  state.outcome=saved.outcome
  if(state.outcome.status==='failed'){state.pendingStart=false;report();return false}
 }
 return true
}
function showMarker(e,scored=false){
 const trigger=!outside&&!inside&&state.pendingStart&&task.startEvent.target===e.id
 if(trigger&&!e.topics?.length)return activate(e)
 if(!scored&&Object.values(e.effects||{}).some(Boolean))return run(async()=>{
  if(await activity(e))showMarker(e,true)
 })
 const q=mission()
 const rule=!inside&&!outside&&ruleAt(q,e.id)
 const linked=rule||!inside&&!outside&&q?.target===e.id
 const finish=()=>completeTarget(q,e.id)
 if(!e.message&&!e.topics?.length&&!rule&&linked&&!scored)return finish()
 show('<small></small><h2></h2><p></p>')
 if(dialog.open)dialog.classList.add('talk')
 $('#body small').textContent=[e.designation||e.role||entityTypes[e.type],e.department].filter(Boolean).join(' · ')
 $('#body h2').textContent=e.name
 $('#body p').textContent=e.message||rule?.label||(e.topics?.length?'What would you like to know?':'No tasks assigned.')
 if(e.topics?.some(t=>Object.values(t.effects||{}).some(Boolean)))add(body,'small','Only your first choice counts toward your attributes.')
 const options=[]
 for(const topic of e.topics||[])options.push(button(topic.question,()=>run(async()=>{
  if(!await activity(e,topic))return
  replyBubble(topic.question)
  $('#body p').textContent=topic.reply
  for(const option of options)option.remove()
  if(trigger)button('Start module',()=>activate(e))
 })))
 if(state.completed?.includes(e.id))button('Completed · Back to campus',()=>dialog.close())
 else if(linked)button(rule?.give?'Collect '+rule.give:'Continue',finish)
 else button(inside?'Back to map':'Back to campus',()=>dialog.close())
}
function checkZones(){
 if(outside||inside||busy||dialog.open||!markers.length||(!mission()&&!passed()&&!state.pendingStart))return
 const here=markers.filter(e=>e.type==='zone'&&Math.abs(x-e.x)<=e.w/2&&Math.abs(y-e.y)<=e.h/2)
 if(state.pendingStart){
  const trigger=here.find(e=>e.id===task.startEvent.target)
  if(trigger&&!occupied.has(trigger.id)){occupied.add(trigger.id);return activate(trigger)}
 }
 const entered=here.filter(e=>!occupied.has(e.id))
 occupied=new Set(here.map(e=>e.id))
 const zone=entered.find(e=>ruleAt(mission(),e.id)&&!state.completed?.includes(e.id))||entered.find(e=>e.id===mission()?.target)||entered.find(e=>e.message||Object.values(e.effects||{}).some(Boolean))
 if(zone)showMarker(zone)
}
function interact(){
 if(busy||sequence)return
 const exit=manualExit(activeLayout,x/16,y/16)
 if(exit)return takeExit(exit)
 const q=mission()
 const remote=remoteHere()
 if(remote&&(remote.kind==='npc'&&nearMarker?.id===remote.id||
  remote.kind==='building'&&!nearMarker&&near>=0&&places[near]===remote.id))
  return completeTarget(q,'map_remote')
 if(nearMarker)return showMarker(nearMarker)
 if(guide>=0){
  show('<small></small><h2></h2>')
  $('#body small').textContent=guide?'CAMPUS DIRECTORY':'DIRECTIONS'
  $('#body h2').textContent=guides[guide][2]
  const custom=q&&destination(task,q)
  const clue=custom&&!guide?['Look for '+custom.name+' in the '+(custom.y<120?'north':custom.y>240?'south':'middle')+' part of campus, '+(custom.x<200?'toward the left.':custom.x>400?'toward the right.':'near the center.')]:directions(guide,q?.target)
  for(const line of clue){
   const p=document.createElement('p')
   p.textContent=line;body.append(p)
  }
  button('Back to campus',()=>dialog.close())
  return
 }
 if(near<0)return
 if(parentMap){
  if(!inside&&!outside&&near===doors.length)return crossPortal(true)
  if(outside&&activeLayout.buildings[near]?.portal?.id===task.campus.id)return crossPortal(false)
 }
 const portal=activeLayout?.buildings?.[near]?.portal
 const entries=portal&&passed()?state.events?.filter(e=>e.map===portal.id):null
 if(entries?.length){
  const entry=entries.find(e=>e.code===state.outcome.nextModule)||entries[0]
  return explore(entry.code,portal.arrival)
 }
 if(!inside&&!outside&&passed()&&state.outcome.nextModule){
  const index=near
  return run(async()=>{
   const next=await storyRPC('play',{code:state.outcome.nextModule})
   const matches=portal?next.campus?.id===portal.id:
    campusKey(next)===campusKey(task)&&next.location===targetName(task,places[index])
   if(!matches)return enterBuilding(index,q)
   await change('continue')
   if(portal&&clear(portal.arrival.x*16,portal.arrival.y*16))
    switchRoom(false,false,[portal.arrival.x*16,portal.arrival.y*16])
   gate()
  })
 }
 enterBuilding(near,q)
}
function enterBuilding(near,q){
 if(inside&&background){
  if(near<doors.length){
   const b=activeLayout.buildings[near]
   if(!travel([...inside,b.id]))feedback('Map unavailable','Reopen the game to reload the linked map.')
   return
  }
  const id=inside.at(-1)
  travel(inside.slice(0,-1),null,id)
  if(!outside&&!inside&&q&&!state.completed?.includes(id)&&(id===q.target||ruleAt(q,id)))return completeTarget(q,id)
  return
 }
 const building=mapStory().campus?.layout.buildings?.[near]
 if(!inside&&(building?.portal||building?.interior)){
  if(!travel([building.id]))feedback('Map unavailable','Reopen the game to reload the linked map.')
  return
 }
 if(!outside&&!inside&&q&&(places[near]===q.target||ruleAt(q,places[near]))){
  if(state.completed?.includes(places[near]))return feedback(places[near],'Objective already complete.')
  return completeTarget(q,places[near])
 }
 if(!inside){
 if(!background&&near===0)return switchRoom(true)
 show('<small>RECEPTION</small><h2></h2><p></p>')
 $('#body h2').textContent=activeLayout?.buildingNames==='hidden'?'Entrance':targetName(mapStory(),places[near])
 $('#body p').textContent=q?'You’re looking for '+targetName(task,q.target)+(background?'.':'. Ask the guard for directions.'):'No tasks assigned.'
 button('Back to campus',()=>dialog.close())
 }else switchRoom(false)
}
function updateEntrance(){
 if(sequence){enter.hidden=true;return}
 if(activeLayout?.buildingNames==='approach'){
  for(const [i,b] of (activeLayout.buildings||[]).entries())if(closeToBuilding(b,x/16,y/16))discover(i)
 }
 const manual=!path.length&&manualExit(activeLayout,x/16,y/16)
 if(manual){
  near=doors.length;guide=-1;nearMarker=null;enter.hidden=false
  enter.textContent=manual.portal.exit.label+' [E]'
  enter.style.left='clamp(88px, '+x*100/width+'%, 100% - 88px)'
  enter.style.top=Math.max(0,y-36)*100/height+'%'
  return
 }
 const startNearby=!inside&&!outside&&state.pendingStart&&[...markers,...staff].find(e=>e.id===task.startEvent.target&&e.type!=='zone'&&Math.hypot(x-e.x,y-e.y)<=18)
 const exitPoint=!startNearby&&parentMap&&!inside&&!outside&&!path.length&&!hasReturnExit()&&
  [returnPoint(),spawn].find(([a,b])=>Math.hypot(x-a,y-b)<=15)
 if(exitPoint){
  near=doors.length;guide=-1;nearMarker=null
  enter.hidden=false
  enter.textContent='Exit to '+pathMap(parentMap.story.campus,parentMap.trail).layout.name+' [E]'
  enter.style.left='clamp(100px, '+exitPoint[0]*100/width+'%, 100% - 100px)'
  enter.style.top=Math.max(0,exitPoint[1]-34)*100/height+'%'
  return
 }
 if(inside){
  if(background){
   const remote=remoteHere()
   const exit=!activeZone&&!hasReturnExit()&&Math.hypot(x-spawn[0],y-spawn[1])<=15
   near=path.length?-1:exit?doors.length:doors.findIndex(([a,b],i)=>{
    const door=activeLayout.buildings[i]
    return (door.portal||door.interior||remote?.kind==='building'&&remote.id===door.id)&&Math.hypot(x-a,y-b)<=10
   })
   nearMarker=near<0&&!path.length?staff.find(e=>Math.hypot(x-e.x,y-e.y)<=18)||inspectMachine(activeLayout,x,y):null
   if(nearMarker){
    enter.hidden=false
    enter.textContent=(nearMarker.type==='sign'?'Read ':nearMarker.type==='object'?'Inspect ':'Talk to ')+nearMarker.name+' [E]'
    enter.style.left='clamp(100px, '+nearMarker.x*100/width+'%, 100% - 100px)'
    enter.style.top=Math.max(6,nearMarker.y-42)*100/height+'%'
    return
   }
   enter.hidden=near<0
   if(near<0)return
   enter.textContent=exit?(inside.length===1?'Exit to campus [E]':'Return [E]'):activeLayout.buildingNames==='hidden'?'Enter [E]':'Enter '+activeLayout.buildings[near].name+' [E]'
   const [a,b]=exit?spawn:doors[near]
   enter.style.left='clamp(76px, '+a*100/width+'%, 100% - 76px)'
   enter.style.top=Math.max(0,b-34)*100/height+'%'
   return
  }
  near=!path.length&&Math.abs(x-300)<24&&y>=308?0:-1
  enter.hidden=near<0
  enter.textContent="Exit Cutting [E]"
  enter.style.left="50%"
  enter.style.top="80%"
  return
 }
 const i=path.length?-1:doors.findIndex(([a,b])=>background?Math.hypot(x-a,y-b)<=10:Math.abs(x-a)<=12&&Math.abs(y-b)<=12)
 const nearby=[...markers,...staff]
 const intended=startNearby
 const marker=path.length?null:intended|| (i>=0?null:nearby.find(e=>e.type!=='zone'&&Math.hypot(x-e.x,y-e.y)<=18)||inspectMachine(activeLayout,x,y)||null)
 const g=i>=0||marker||path.length?-1:guides.findIndex(([a,b])=>Math.hypot(x-a,y-b)<=24)
 if(i===near&&g===guide&&marker===nearMarker)return
 nearMarker=marker
 near=i
 guide=g
 enter.hidden=i<0&&g<0&&!marker
 if(marker){
  enter.textContent=({npc:'Talk to ',sign:'Read ',object:'Inspect '})[marker.type]+marker.name+' [E]'
  enter.style.left='clamp(100px, '+marker.x*100/width+'%, 100% - 100px)'
  enter.style.top=Math.max(6,(marker.y-42)*100/height)+'%'
  return
 }
 if(g>=0){
  const [a,b]=guides[g]
  enter.textContent=g?'Read sign [E]':'Ask guard [E]'
  enter.style.left='max(80px, '+a/6+'%)'
  enter.style.top=(b-40)/3.6+'%'
  return
 }
 if(i<0)return
 discover(i)
 enter.textContent=activeLayout?.buildingNames==='hidden'?'Enter [E]':'Enter '+targetName(mapStory(),places[i])+' [E]'
 enter.style.left='clamp(76px, '+doors[i][0]*100/width+'%, 100% - 76px)'
 enter.style.top=Math.max(12,doors[i][1]-34)*100/height+'%'
}
enter.onclick=interact
function replyBubble(text){
 body.querySelector('.mine')?.remove()
 if(text){
  const bubble=add(body,'div',text)
  bubble.className='mine'
  body.querySelector('h2').before(bubble)
 }
}
function show(html){
 dialog.classList.remove('talk')
 dialog.scrollTop=0
 leaveScene()
 keys.clear();path=[];dialog.classList.remove("locked");body.innerHTML=html
 if(!dialog.open)dialog.showModal()
}
$('#close').onclick=()=>{
 if(user&&!busy&&!dialog.classList.contains('locked'))dialog.close()
}
dialog.oncancel=e=>{
 if(!user||busy||dialog.classList.contains('locked'))e.preventDefault()
}
$("#help").onclick=()=>show("<h2>Explore the campus</h2><p>Walk with WASD or the arrow keys. Press E near the guard or a green sign to get directions. Up is north.</p><p>Approach a door to discover its building. Press E to enter. Return to the marked exit and press E to finish a building visit. Leave Cutting through the south exit. Outside missions you can click to walk.</p><p>Press E to talk or inspect. Finish required objectives before the final stop. Your items carry over until you restart.</p><p>Review your scores in Attributes. Any negative score ends the game.</p>")
function visit(i){
 dialog.close()
 if(inside)switchRoom(false)
 keys.clear()
 path=route(x,y,...doors[i])
 updateEntrance()
}
canvas.onclick=e=>{
 if(sequence?.locked||busy||mission())return
 const rect=canvas.getBoundingClientRect()
 const a=(e.clientX-rect.left)*width/rect.width,b=(e.clientY-rect.top)*height/rect.height
 if(sequence)return go(a,b)
 if(inside){
 if(!background&&b>333&&Math.abs(a-300)<40)return go(300,326)
  return go(a,b)
 }
 const i=sites.findIndex(([u,v,w,h])=>a>=u&&a<=u+w&&b>=v&&b<=v+h)
 if(i>=0)visit(i)
 else {path=route(x,y,a,b);updateEntrance()}
}
window.onkeydown=e=>{
 if(!user||dialog.open||panel.open||busy||(!passed()&&!mission()&&!state.pendingStart))return
 const k=e.key.toLowerCase()
 if(sequence?.blocked&&k==='e')return beginSequence()
 if(sequence?.locked||sequence&&k==='e')return
 if(k==='e'){
  if(e.repeat)return
  if(near>=0||guide>=0||nearMarker)interact()
  else if(passed())report(true)
 }else if(['w','a','s','d','arrowleft','arrowright','arrowdown','arrowup'].includes(k)){
  e.preventDefault();path=[];keys.add(k)
 }
}
window.onkeyup=e=>keys.delete(e.key.toLowerCase())
window.onblur=()=>keys.clear()
let last=0,budget=0
function takeExit(zone){
 const portal=zone.portal,point=[portal.arrival.x*16,portal.arrival.y*16]
 const trail=Array.isArray(inside)?inside:[]
 const prior=ancestorTrail(mapStory().campus,trail,portal)
 const parent=parentMap&&pathMap(parentMap.story.campus,parentMap.trail)?.portal
 let target=prior
 const wasOutside=outside
 if(!target&&!outside&&parent?.id===portal.id&&parent.revision===portal.revision){
  outside=true;target=parentMap.trail
 }else if(!target&&outside&&task.campus?.id===portal.id&&task.campus.revision===portal.revision){
  outside=false;target=[]
 }
 if(!target)target=[...trail,zone.id]
 if(target.length>25||!travel(target,point)){
  outside=wasOutside
  feedback('Exit unavailable','Reload the game to refresh the linked maps.')
  return true
 }
 savePosition()
 if(portal.fade&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  world.animate([{opacity:.1},{opacity:1}],{duration:portal.fade})
 return true
}
function crossPath(ox,oy){
 if(!background||busy||dialog.open||panel.open||(!mission()&&!passed()&&!state.pendingStart))return
 const hit=crossing(activeLayout,hasReturnExit()?null:activeZone,{x:ox/16,y:oy/16},{x:x/16,y:y/16})
 if(!hit)return
 if(hit.portal?.exit)return takeExit(hit)
 const back=hit==='return',portal=back?activeZone:hit.portal
 const trail=back?inside.slice(0,-1):[...(inside||[]),hit.id]
 const zone=back&&resolveTrip(inside)?.zone
 const point=zone&&[(zone.x+zone.w/2)*16,(zone.y+zone.h/2)*16]
 if(!travel(trail,point))return feedback('Map unavailable','Reopen the game to reload the linked map.')
 savePosition()
 if(portal.fade&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  world.animate([{opacity:.1},{opacity:1}],{duration:portal.fade})
 return true
}
let sequence=null
const sequencePending=()=>passed()&&state.outcome.revision===task.revision&&task.sequence?.[state.outcome.sequenceStep||0]
const sequenceHelp=$('#mission span').textContent
function endSequence(){
 sequence=null
 $('#mission span').textContent=sequenceHelp
 keys.clear();path=[]
}
function beginSequence(resume=false){
 leaveScene();dialog.close();keys.clear();path=[]
 const i=state.outcome.sequenceStep||0,s=task.sequence[i]
 const scene=sequenceScene(task,task.sequence,i)
 const current=sequence={s,i,scene,time:0,locked:scene.locked||['player','follow','say','map','next','lock'].includes(s.kind)}
 if(resume){
  // Story responses contain fresh layout objects even when the player hasn't changed maps.
  const samePlace=!outside&&JSON.stringify(inside||[])===JSON.stringify(scene.trail)
  const local=positionKey&&JSON.parse(localStorage.getItem(positionKey)||'null')
  const latest=samePlace&&local?.sequenceKey===sequenceKey()&&local.x===x&&local.y===y
  outside=false
  const point=latest?[x,y]:state.outcome.sequencePoint
  if(!samePlace&&scene.trail.length)travel(scene.trail,point)
  else if(!samePlace){
   setCampus();switchRoom(false,true,point&&clear(...point)?point:spawn)
  }else if(point&&clear(...point)){[x,y]=point;track()}
 }
 if(!scene.trail.length)scene.entities=scene.entities.map(e=>scene.positions[e.id]?e:carriedActor(e))
 animated=false
 markers=scene.trail.length?[]:scene.entities
 staff=scene.trail.length?scene.entities:[]
 enter.hidden=resumeMission.hidden=true
 for(const label of labels)label.disabled=true
 renderNeeded=true
 $('#mission').hidden=false
 $('#mission small').textContent=task.code+' · '+(i+1)+' / '+task.sequence.length
 $('#mission h2').textContent=s.kind==='wait'?'Reach the destination':task.title
 $('#mission p').textContent=scene.hint||({walk:'Watch the guide.',follow:'Following the guide.',player:'Walking to the destination.',wait:'Walk to the gold marker.'})[s.kind]||'Module complete'
 $('#mission span').textContent=current.locked?'Movement paused':'WASD / arrows or click to walk'
 if(s.kind==='say'){
  show('<h2></h2><p></p>')
  dialog.classList.add('talk','locked')
  $('#body h2').textContent=s.speaker||task.title
  $('#body p').textContent=s.text
  button('Continue',()=>advanceSequence(current))
 }
 if(['walk','follow','player'].includes(s.kind)){
  const actor=current.actor=s.kind==='player'?null:scene.entities.find(e=>e.id===s.actor)
  const from=actor||{x,y}
  current.points=route(from.x,from.y,s.x,s.y).reverse()
  if(!current.points.length&&Math.hypot(from.x-s.x,from.y-s.y)>4)return blockedWalk(current)
  current.points.push([s.x,s.y])
  if(s.kind==='follow'){
   const approach=route(x,y,actor.x,actor.y).reverse()
   if(!approach.length&&Math.hypot(x-actor.x,y-actor.y)>4)return blockedWalk(current)
   current.follow=[...approach,...current.points.slice(0,-8)]
  }
 }
}
function blockedWalk(current){
 current.blocked=true
 show('<h2>Path blocked</h2><p>There is no clear route from this position. Move closer and retry.</p>')
 current.locked=false
 button('Move closer',()=>dialog.close())
 $('#mission span').textContent='Walk closer and press E to retry'
}
function advanceSequence(current){
 if(current!==sequence||busy||current.saving)return
 current.saving=true
 keys.clear();path=[]
 run(async()=>{
  try{
   const {s,i}=current
   const fields={step:i,module:task.code,revision:task.revision,runId:state.runId??state.startedAt,x,y}
   if(s.kind==='next'){
    const here=[x,y]
    const dest=current.scene.destination
    await change('sequence',fields)
    endSequence()
    if(dest?.id===task.campus?.id){
     outside=false;setCampus()
     carriedPositions=Object.fromEntries(current.scene.entities
      .filter(e=>e.profileId&&current.scene.positions[e.id])
      .map(e=>[e.profileId,{x:e.x,y:e.y}]))
     switchRoom(false,false,clear(...here)?here:spawn)
     savePosition()
    }
    return gate()
   }
   const trail=s.kind==='map'?[...current.scene.trail,s.portal]:null
   if(trail){
    const arrival=resolveTrip(trail)?.arrival
    if(!arrival)throw Error('The linked map is unavailable.')
    fields.x=arrival.x*16;fields.y=arrival.y*16
   }
   const saved=await storyRPC('sequence',fields)
   if(sequence!==current)return
   state.outcome=saved.outcome
   if(trail)travel(trail)
   savePosition()
   if(sequencePending())return beginSequence()
   endSequence();dialog.close();paint()
   if(!passed())report()
  }catch(error){
   current.saving=false
   show('<h2>Sequence paused</h2><p></p>')
   $('#body p').textContent=error.message
   button('Retry',()=>advanceSequence(current))
  }
 })
}
function tickSequence(dt){
 const current=sequence
 if(!current||current.saving||current.blocked||busy||dialog.open||panel.open||document.querySelector('#studio[open]'))return
 const {s,points,actor,follow}=current
 current.time+=Math.min(80,dt)
 if(s.kind==='say'){beginSequence();return}
 if(s.kind==='wait'&&(Math.abs(x-s.x)*2>s.w||Math.abs(y-s.y)*2>s.h)){
  const direction=['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(Math.atan2(s.y-y,s.x-x)*4/Math.PI)+8)%8]
  const text=direction+' '+Math.ceil(Math.hypot(s.x-x,s.y-y)/16)+' tiles · WASD or click to walk'
  if($('#mission span').textContent!==text)$('#mission span').textContent=text
  return
 }
 if(s.kind==='pause'&&current.time<s.seconds*1000)return
 if(points){
  const n=Math.floor(current.time*s.speed/2000)
  const pos=points[Math.min(points.length-1,n)]
  if(actor){
   actor.facing=Math.sign(pos[0]-actor.x)||actor.facing
   actor.stride=n>=points.length?0:Math.sin(current.time/90)>0?1:-1
   ;[actor.x,actor.y]=pos
  }else [x,y]=pos
  if(follow?.length&&n>=8)[x,y]=follow[Math.min(follow.length-1,n-8)]
  renderNeeded=true
  if(n<points.length||follow&&n<follow.length+8)return
 }
 advanceSequence(current)
}
function drawSequence(){
 if(background)drawCustom()
 else base.drawCampus(canvas.getContext('2d'),markers)
 const s=sequence.s
 if(s.kind!=='wait')return
 const ctx=canvas.getContext('2d')
 ctx.save()
 ctx.fillStyle='#ffcf6244';ctx.strokeStyle='#704300';ctx.lineWidth=4
 ctx.fillRect(s.x-s.w/2,s.y-s.h/2,s.w,s.h)
 ctx.strokeRect(s.x-s.w/2,s.y-s.h/2,s.w,s.h)
 ctx.strokeStyle='#ffdc69';ctx.lineWidth=2
 ctx.strokeRect(s.x-s.w/2,s.y-s.h/2,s.w,s.h)
 ctx.restore()
}
function frame(t){
 if(!user)return requestAnimationFrame(frame)
 if(animation){
  if(animation.render(t)&&chat.hidden){
   chat.hidden=false
   $("#skip").hidden=true
  }
  last=t
  return requestAnimationFrame(frame)
 }
 if(!sequence&&animated&&!dialog.open&&!panel.open&&!busy&&!document.querySelector('#studio[open]')){
  walkTime+=Math.min(80,t-last)
  staff=staff.map(e=>e._source?{...walkFrame(e._source,walkTime),_source:e._source}:e)
  markers=markers.map(e=>e._source?{...walkFrame(e._source,walkTime),_source:e._source}:e)
  updateEntrance();renderNeeded=true
 }
 if(state.pendingStart&&!busy&&!dialog.open&&task.startEvent.kind==='zone'&&!occupied.size)checkZones()
 const ox=x,oy=y
 if(sequence)tickSequence(t-last)
 budget+=Math.min(12,(t-last)*.2)
 last=t
 const held=(a,b)=>keys.has(a)||keys.has(b)
 while(budget>=2){
  budget-=2
  if(sequence&&(sequence.locked||busy||dialog.open||panel.open))continue
  if(path.length){[x,y]=path.pop();continue}
  const dx=2*(held('d','arrowright')-held('a','arrowleft'))
  const dy=2*(held('s','arrowdown')-held('w','arrowup'))
  const free=inside&&!background?walkable:clear
  if(free(x+dx,y))x+=dx
  if(free(x,y+dy))y+=dy
 }
 const moving=x!==ox||y!==oy
 if(moving&&sequence){track();rememberPosition()}
 else if(moving&&!crossPath(ox,oy)){
  rememberPosition()
  updateEntrance()
  if(!remoteZone())checkZones()
  track()
 }
 if(!background||moving||renderNeeded)base.draw(x,y,-1,t,moving,sequence?drawSequence:background?drawCustom:inside?room:null,markers)
 renderNeeded=moving
 requestAnimationFrame(frame)
}
const project=import.meta.env.VITE_SUPABASE_PROJECT_ID
const apiKey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const sessionKey='shiftcraft-session-'+project
const configured=project && apiKey?.startsWith('sb_publishable_')

async function account(op,fields={},rpc="game_account"){
 const response=await fetch('https://'+project+'.supabase.co/rest/v1/rpc/'+rpc,{
  method:'POST',headers:{apikey:apiKey,'Content-Type':'application/json'},
  body:JSON.stringify({op,...fields}),signal:AbortSignal.timeout(15000)
 })
 if(!response.ok)throw new Error(fields.action==='publish'?'Check module links or reload the latest revision.':'Game service unavailable. Please retry.')
 const data=await response.json()
 if(data.expired && fields.ticket===sessionStorage.getItem(sessionKey)){
  sessionStorage.removeItem(sessionKey)
  if(user){panel.close();user=null;accountScreen()}
 }
 if(data.error)throw new Error(data.error)
 return data
}
$('#account').onclick=()=>{
 if(busy)return
 if(user){
  show('<h2>Account</h2><p></p><button>Sign out</button><button id="reset">Restart game</button>')
  $('#reset').onclick=resetMenu
  if(canReplay())button('Replay current module',replayMenu)
  button('Change outfit',()=>chooseOutfit(false))
  editorButton()
  $('#body p').textContent=user.username+' · '+user.email
  $('#body button').onclick=()=>run(signOut)
  return
 }
 accountScreen()
}
async function signOut(){
 try{await account('logout',{ticket:user.token})}
 catch{alert('Signed out locally. The server session could not be revoked and will expire within 24 hours.')}
 finally{sessionStorage.removeItem(sessionKey);accountScreen()}
}
function accountScreen(){
 endSequence()
 user=null;state={};task=null;positionKey=null
 discovered.clear()
 clearTimeout(positionTimer)
 paint()
 if(!configured){
  show('<div class="entry"><div class="skyline"><h1>Optimizar <span>- The Game</span></h1></div><div id="auth"><h2>Sign-in unavailable</h2><p>Account access is required. Please contact the game administrator to configure Supabase.</p></div></div>')
  return
 }
 show(`<div class="entry">
 <div class="skyline">
  <h1>Optimizar <span>- The Game</span></h1>
 </div>
 <form id="auth">
  <small>ENGINEER ACCESS</small>
  <h2>Welcome to the factory</h2>
  <div class="modes">
   <button type="button" aria-pressed="true">Log in</button>
   <button type="button" aria-pressed="false">Sign up</button>
  </div>
  <label hidden>Username <span>· Your name in the game</span>
   <input name="player" disabled required maxlength="30" autocomplete="nickname">
  </label>
  <label>Email<input type="email" name="mail" required maxlength="254" autocomplete="username"></label>
  <label for="password">Password</label>
  <div class="password"><input id="password" type="password" name="pw" required minlength="8" maxlength="72" autocomplete="current-password">
   <button type="button" id="reveal" aria-label="Show password">Show</button>
  </div>
  <span>At least 8 characters.</span>
  <div role="status"></div>
  <button type="submit">Log in</button>
 </form></div>`)

 const form=$('#auth'), {player,mail,pw}=form.elements
 const reveal=$('#reveal')
 function showPassword(visible){
  pw.type=visible?'text':'password'
  reveal.textContent=visible?'Hide':'Show'
  reveal.setAttribute('aria-label',reveal.textContent+' password')
 }
 reveal.onclick=()=>showPassword(pw.type==='password')
 const status=form.querySelector('[role=status]')
 const submit=form.querySelector('[type=submit]')
 const modes=form.querySelectorAll('.modes button')
 function switchMode(signup){
  showPassword(false)
  player.parentElement.hidden=player.disabled=!signup
  modes[0].setAttribute('aria-pressed',!signup)
  modes[1].setAttribute('aria-pressed',signup)
  pw.autocomplete=signup?'new-password':'current-password'
  pw.value=status.textContent=''
  submit.textContent=signup?'Create account':'Log in'
  ;(signup?player:mail).focus()
 }
 modes[0].onclick=()=>switchMode(false)
 modes[1].onclick=()=>switchMode(true)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(busy)return
  const signup=!player.disabled
  if(signup&&!player.value.trim())return status.textContent='Enter your game name.'
  if([...pw.value].length<8)return status.textContent='Use at least 8 characters.'
  if(new TextEncoder().encode(pw.value).length>72)return status.textContent='Password is too long.'
  const fields={mail:mail.value.trim(),pw:pw.value}
  if(signup)fields.game_name=player.value.trim()
  busy=true
  form.inert=true
  status.textContent='Please wait…'
  try{
   await loadUser(await account(signup?'signup':'login',fields))
  }catch(err){status.textContent=err.message}
  finally{busy=false;form.inert=false}
 }
}
let state={}
const waiting=()=>state.outcome?.readyAt>Date.now()
const passed=()=>!waiting()&&state.outcome&&(state.outcome.status?state.outcome.status==='passed':!Object.values(state.outcome.scores).some(v=>v<0))
async function storyRPC(action,payload={},ticket=user?.token){
 if(!ticket)throw Error('Please sign in again.')
 const data=await account(undefined,{action,payload,ticket},'game_story')
 if(data.serverNow){
  data.runId=data.startedAt
  const offset=Date.now()-data.serverNow
  if(data.startedAt)data.startedAt+=offset
  if(data.outcome?.readyAt)data.outcome.readyAt+=offset
 }
 return data
}
function editorButton(){
 if(!user||!state.editor)return
 button('Story editor',()=>run(async()=>{
  const {stories}=await storyRPC('editor')
  const maps=(action,payload)=>account(undefined,{ticket:user.token,action,payload},'game_maps')
  openEditor(stories,async doc=>(await storyRPC('publish',doc)).stories,()=>run(async()=>{await change("load");start()}),maps,code=>storyRPC('responses',{code}),async()=>(await storyRPC('editor')).stories)
 }))
}
const tools=toolbox(show,()=>state.notes,memo=>change('notes',{memo}))
async function change(action,fields={}){
 const player=user
 const saved=await storyRPC(action,fields)
 if(!player||player!==user)throw Error('Please sign in again.')
 const switching=campusKey(task)!==campusKey(saved.story)||task.code!==saved.story.code
 if(switching){
  savePosition()
  parentMap=await findParent(saved.story,player.token,action==='reset'?null:task)
 }
 state=saved
 task=state.story
 if(switching){
  restoreCampus()
  if(action==='explore'&&parentMap)crossPortal(false)
 }
 await prepareMissionParent()
}
const clock=$('#clock')
function updateClock(){
 const value=gameClock(state.startedAt?Date.now()-state.startedAt:0)
 if(clock.textContent!==value)clock.textContent=value
}
setInterval(updateClock,250)
function mission(){
 const r=state.outcome
 if(!state.pendingStart&&r?.status==='active'&&!waiting()&&r.revision===task.revision)
  return task.nodes.find(n=>n.id===r.node&&n.type==='exploration')
}
// Keep walking coordinates local to this account and playthrough.
let positionKey,positionTimer
function sequenceKey(){
 return sequencePending()?[task.code,task.revision,state.outcome.sequenceStep||0].join(':'):undefined
}
function savePosition(){
 clearTimeout(positionTimer)
 if(positionKey)localStorage.setItem(positionKey,JSON.stringify({x,y,inside,outside,backRoute:parentMap?{code:parentMap.story.code,trail:parentMap.trail,door:parentMap.door.id}:null,carriedPositions,positionModule:task.code,sequenceKey:sequenceKey(),discovered:[...discovered]}))
}
window.addEventListener('pagehide',savePosition)
function rememberPosition(){
 if(!positionKey)return
 clearTimeout(positionTimer)
 positionTimer=setTimeout(savePosition,150)
}
function updateInventory(){
 const q=mission(),items=state.inventory||[],done=state.completed||[]
 $('#inventory').hidden=!user||(!q&&!passed())
 $('#inventory').textContent='Inventory · '+items.length
 const list=$('#checklist')
 list.replaceChildren();list.hidden=!q?.rules?.length
 if(list.hidden)return
 for(const r of [...objectives(q),ruleAt(q,q.target)||{label:targetName(task,q.target),target:q.target,required:true}]){
  const row=document.createElement('span')
  const complete=done.includes(r.target)
  row.classList.toggle('done',complete)
  row.textContent=(complete?'✓ ':r.target===q.target?'Finish · ':'○ ')+r.label+(r.required?'':' (optional)')+
   (!complete&&r.need&&!items.includes(r.need)?' · Needs '+r.need:'')
  list.append(row)
 }
}
$('#inventory').onclick=()=>{
 if(busy)return
 show('<small>CURRENT RUN</small><h2>Inventory</h2>')
 for(const item of state.inventory||[]){
  const row=document.createElement('p')
  row.className='inventoryItem';row.textContent=item;body.append(row)
 }
 if(!state.inventory?.length)body.append('No items collected yet.')
 button('Back to campus',()=>dialog.close())
}
function paint(){
 const q=mission()
 updateInventory()
 renderNeeded=true
 refreshActors()
 occupied.clear()
 if(user)updateEntrance()
 refreshLabels()
 $('#mission').hidden=!q&&!state.pendingStart
 if(state.pendingStart){
  $('#mission').hidden=!task.startEvent.hint
  $('#mission small').textContent=task.code
  $('#mission h2').textContent=task.title
  $('#mission p').textContent=task.startEvent.hint
 }
 labels.forEach(el=>el.disabled=!!q)
 if(q){
  $('#mission small').textContent=task.code+' / '+(q.remote?q.remote.name+' · '+q.remote.label:'ACTIVE MISSION')
  $('#mission h2').textContent=q.speaker
  $('#mission p').textContent=q.text
 }
 $('#account').textContent=user?user.username+' ▾':'Account'
 updateClock()
 tools.disabled=!passed()
 $('#journal').hidden=!passed()
 $('#modules').hidden=!user
 $('main').inert=!passed()&&!q&&!state.pendingStart
}
async function run(fn){
 if(busy)return
 busy=true
 body.inert=true
 try{await fn()}catch(e){alert(e.message)}
 finally{busy=false;body.inert=false}
}
function button(text,fn){
 const b=document.createElement('button')
 b.textContent=text
 b.onclick=fn
 ;(body.querySelector('footer')||body).append(b)
 return b
}
const panel=document.createElement('dialog')
panel.id='playerPanel'
panel.onclose=()=>{if(!panel.open)panel.remove()}
function openPanel(title){
 if(!panel.isConnected)document.body.append(panel)
 keys.clear();path=[]
 panel.innerHTML='<button class="dismiss" aria-label="Close">×</button><h2></h2>'
 panel.querySelector('h2').textContent=title
 panel.querySelector('button').onclick=()=>panel.close()
 if(!panel.open)panel.showModal()
}
function add(parent,tag,label,click){
 const item=document.createElement(tag)
 item.textContent=label
 if(click)item.onclick=click
 parent.append(item)
 return item
}
async function modules(){
 openPanel('Modules played')
 const loading=add(panel,'p','Loading your history…')
 let list
 try{
  list=(await storyRPC('history')).played
  if(!Array.isArray(list))throw Error('History unavailable.')
 }catch(error){
  if(loading.isConnected)loading.textContent=error.message
  return
 }
 if(!loading.isConnected)return
 loading.remove()
 if(!list.length)add(panel,'p','Your first module will appear here when you start.')
 for(const m of list){
  const group=add(panel,'details','')
  group.open=m.code===task.code
  add(group,'summary',m.code+' · '+m.title)
  const topics=add(group,'ol','')
  for(const text of m.topics)add(topics,'li',text)
 }
}
function scores(){
 openPanel('Attributes')
 add(panel,'p','Each attribute starts at 0 and can reach 50.')
 const values=attributes.map(k=>state.outcome?.scores?.[k]??0)
 const max=50
 attributes.forEach((name,i)=>{
  const row=add(panel,'label',name)
  add(row,'strong',values[i]+' / '+max)
  const bar=add(row,'meter','')
  bar.max=max;bar.value=values[i]
 })
}
function settings(){
 openPanel('Account settings')
 add(panel,'p',user.username+' · '+user.email)
 add(panel,'button','Restart game',resetMenu).id='reset'
 add(panel,'button','Sign out',()=>{panel.close();run(signOut)})
}
function lock(){
 dialog.classList.add('locked')
 const nav=body.querySelector('footer')||add(body,'footer','')
 add(nav,'button','Module',modules)
 add(nav,'button','Attributes',scores)
 add(nav,'button','Account settings',settings)
 editorButton()
}
function presentOutcome(){
 if(waiting()||state.outcome.status==='active')gate()
 else report()
}
function gate(){
 if(state.pendingStart||mission()){
  leaveScene();dialog.close();dialog.classList.remove('locked')
  paint();updateEntrance()
  return
 }
 const r=state.outcome
 const q=task.nodes.find(n=>n.id===(r?.node||task.start))
 const inline=task.code==='D1M1'&&!q?.response&&(!task.startEvent||task.startEvent.kind==='auto')
 paint()
 if(inline)conversation()
 else show('<small></small><h2></h2><p></p>')
 if(dialog.open)dialog.classList.add('talk')
 $('#body small').textContent=inline?'DAY 1 / MODULE 1  ·  '+task.location:task.code+' · '+task.title
 if(!q||r&&r.revision!==task.revision){
  $('#body p').textContent='The story changed. Restart to load the new version.'
  return lock()
 }
 if(r?.readyAt>Date.now()){
  $('#body h2').textContent=task.location
  $('#body p').remove()
  countdown(inline?body.querySelector('article'):body,r.readyAt,presentOutcome)
  lock()
  return
 }
 $('#body h2').textContent=inline?q.speaker:task.location+' · '+q.speaker
 $('#body p').textContent=q.text
 if(q.response){
  responseForm(body,q,answers=>run(async()=>{
   await change('answer',{module:task.code,node:q.id,revision:task.revision,answers})
   presentOutcome()
  }))
  return lock()
 }
 q.choices.filter(c=>available(c,r?.scores)).forEach(c=>{
  const option=button(c.answer,()=>run(async()=>{
   await change('answer',{module:task.code,node:q.id,choice:c.id,revision:task.revision})
   if(inline)previous=c.answer
   presentOutcome()
   if(dialog.open&&dialog.classList.contains('talk'))replyBubble(c.answer)
  }))
  if(inline)body.querySelector('.answers').append(option)
 })
 lock()
}
function report(){
 paint()
 const ok=passed()
 const inline=task.code==="D1M1"&&!scene.hidden
 if(inline){
  conversation()
  body.querySelector('article h2').textContent=state.outcome.speaker||'Guard'
  body.querySelector('article p').textContent=state.outcome.reply
  body.querySelector('.answers').innerHTML='<h2>'+(ok?'Module complete':'Game over · You’re fired')+'</h2>'
 }else show('<small></small><h2>'+(ok?'Module complete':'Game over · You’re fired')+'</h2><p></p><dl></dl>')
 $('#body small').textContent=task.code+' · '+task.location
 if(!inline)dialog.classList.add('talk')
 if(!inline)$('#body p').textContent=(state.outcome.speaker||'Guard')+' — '+state.outcome.reply
 if(sequencePending()){
  dialog.classList.add('locked')
  button('Continue',()=>beginSequence(true))
 }
 else if(ok&&inline)button('Close',()=>{leaveScene();dialog.close()})
 if(inline)body.querySelector('.answers').append(...body.querySelectorAll('footer button'))
 if(!ok)lock()
}
function replayMenu(){
 openPanel('Replay '+task.title+'?')
 add(panel,'p','Scores and inventory return to their values at module entry. Submitted answers are kept.')
 add(panel,'button','Replay',()=>{panel.close();activate({type:task.startEvent.kind,id:task.startEvent.target},true)})
}
function resetMenu(){
 openPanel('Restart game?')
 add(panel,'p','All modules, scores, objectives and inventory will reset. Your notes will be kept.')
 add(panel,'button','Restart',()=>{panel.close();run(async()=>{await change('reset');start()})})
}
function restoreCampus(){
 outside=false
 setCampus()
 positionKey=positionId(user.email,state)
 const p=JSON.parse(localStorage.getItem(positionKey)||'null')
 carriedPositions=p?.positionModule===task.code?p.carriedPositions||{}:{}
 if(parentMap&&p?.outside){
  outside=true
  setCampus(parentMap.story.campus.layout)
 }
 discovered=new Set(p?.discovered||[])
 if(places.includes(state.checkpoint))discovered.add(state.checkpoint)
 if(!background&&p?.inside)discovered.add('Cutting')
 const trail=typeof p?.inside==='string'?[p.inside]:p?.inside
 if(background&&Array.isArray(trail)&&trail.length&&trail.length<=25&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&travel(trail,[p.x,p.y]))return
 if(p&&!(p.inside&&background)&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&(p.inside&&!background?walkable:clear)(p.x,p.y))
  switchRoom(!!p.inside,false,[p.x,p.y])
 else {
  const marker=task.entities?.find(e=>e.id===state.checkpoint)
  switchRoom(false,true,marker?[marker.x,marker.y]:doors[places.indexOf(state.checkpoint)])
 }
}
function start(){
 endSequence()
 leaveScene()
 tools.reset()
 restoreCampus()
 paint()
 if(!state.outcome||waiting()||state.outcome.status==='active')gate()
 else if(!passed())report()
 else if(sequencePending())beginSequence(true)
 else dialog.close()
}
function chooseOutfit(first){
 show('<small>EMPLOYEE UNIFORM</small><h2>Choose your outfit</h2><p>Select the color you’ll wear on the factory floor.</p><div class="uniforms"></div>')
 if(first)dialog.classList.add('locked')
 let selection=user.outfit||'Blue'
 const group=$('.uniforms')
 for(const name of Object.keys(base.uniforms)){
  const b=document.createElement('button'),icon=document.createElement('canvas')
  icon.width=10;icon.height=15;base.portrait(icon,name)
  b.append(icon,name);group.append(b)
  b.setAttribute('aria-pressed',name===selection)
  b.onclick=()=>{
   selection=name
   for(const option of group.children)option.setAttribute('aria-pressed',option===b)
  }
 }
 button(first?'Start game':'Save outfit',()=>run(async()=>{
  await storyRPC('outfit',{color:selection})
  user.outfit=selection;base.wear(selection);renderNeeded=true
  dialog.classList.remove('locked');dialog.close()
  if(first)start()
 }))
 if(first)button('Sign out',()=>run(signOut))
}
async function loadUser(data){
 const saved=await storyRPC('load',{},data.token)
 const remembered=JSON.parse(localStorage.getItem(positionId(data.email,saved))||'null')?.backRoute
 parentMap=await findParent(saved.story,data.token,null,remembered)
 task=saved.story
 sessionStorage.setItem(sessionKey,data.token)
 user=data
 state=saved
 await prepareMissionParent()
 user.outfit=saved.outfit
 base.wear(saved.outfit)
 if(saved.outfit===null)return chooseOutfit(true)
 start()
}
$('#journal').onclick=scores
$('#modules').onclick=modules
paint()
requestAnimationFrame(frame)
$('header').inert=true
if(configured){
 const ticket=sessionStorage.getItem(sessionKey)
 if(ticket){
  try{await loadUser({...await account('restore',{ticket}),token:ticket})}
  catch(err){accountScreen();$('#auth [role=status]').textContent=err.message}
 }else accountScreen()
}else accountScreen()
$('header').inert=false
