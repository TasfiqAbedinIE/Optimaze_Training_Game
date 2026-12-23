import {characterLibrary} from './character-library.js'
import {activityEffects} from './activity-effects.js'
import {walkIssue,walkFrame,walkPanel} from './walks.js'
import * as base from './map.js'
import {campus} from './buildings.js'
import {campusCanvas} from './terrain.js'
import {places as defaultPlaces,entityTypes} from './story.js'

export function placementError(e,entities,layout){
 const {clear,doors,guides,width=600,height=360}=layout?campus(layout):base
 if(e.x<10||e.x>width-10||e.y<16||e.y>height-17||!clear(e.x,e.y)||(!layout&&!(e.x===32&&e.y===304)&&!base.route(32,304,e.x,e.y).length))return 'Choose reachable ground outside buildings and trees.'
 const pathError=walkIssue(e,clear)
 if(pathError)return pathError
 if(e.type==='zone'){
  if(e.x-e.w/2<0||e.y-e.h/2<0||e.x+e.w/2>width||e.y+e.h/2>height)return 'Keep the full zone inside the campus.'
  return
 }
 const reserved=[...doors,...(e.id.startsWith('actor_')?[]:[...layout?.characters||[],...layout?.signs||[]].map(o=>[o.x,o.y])),...guides,...entities.filter(o=>o!==e&&o.type!=='zone').map(o=>[o.x,o.y])]
 if(reserved.some(([x,y])=>Math.hypot(x-e.x,y-e.y)<28))return 'Move farther from other markers, signs or entrances.'
}
export function editMap(root,doc,node,save,maps,record=null,onProfile=()=>{}){
 const modal=document.createElement('dialog')
 modal.className='mapStudio'
 modal.innerHTML=`<div class="row"><h2>Map editor</h2><label>Edit map<select id="editLayout"></select></label><button class="cancel">Cancel</button></div>
 <div class="mapGrid"><div class="mapStage">
 <div class="palette"></div>
 <canvas width="600" height="360" aria-label="Campus layout"></canvas>
 <p role="status"></p></div>
 <div class="mapSide"><b class="mapTitle"></b><div class="layers"></div><div class="props"></div></div></div>
 <div class="row"><span>Changes stay in this module draft until you publish.</span><button class="publish">Apply map</button></div>`
 root.append(modal)
 const $=s=>modal.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d')
 const layout=record?.layout||doc.campus?.layout
 const {clear,sites,doors,places=defaultPlaces,width=600,height=360}=layout?campus(layout):base
 const title=id=>layout?.buildings?.find(b=>b.id===id)?.name||id
 canvas.width=width;canvas.height=height;canvas.style.aspectRatio=width+'/'+height
 const terrain=layout?campusCanvas(layout,()=>paint()):null
 const entities=structuredClone((record?[...layout.characters||[],...layout.signs||[]]:doc.entities)||[]),missions=record?[]:doc.nodes.filter(n=>n.type==='exploration')
 const picking=!record&&node.type==='exploration'&&!node.remote
 let target=picking?node.target:null,active=entities.find(e=>e.id===target),tool='',drag
 const status=text=>$('p').textContent=text
 const action=(parent,text,fn)=>{
  const b=document.createElement('button')
  b.textContent=text;b.onclick=fn;parent.append(b);return b
 }
 const picker=$('#editLayout')
 let original=JSON.stringify(entities)
 picker.add(new Option('Module · '+(doc.campus?.layout.name||'Default campus'),''))
 if(record){
  $('.cancel').textContent='Close'
  $('.publish').textContent=record.apply?'Apply to map':'Save map draft'
  $('span').textContent='People and signs are shared across modules using this map. Publish the map in Map builder to make a new version.'
 }
 if(record?.apply){picker.parentElement.hidden=true;$('h2').textContent='People & signs'}
 else maps('list',{}).then(({maps:list})=>{
  for(const m of list)picker.add(new Option('Draft · '+m.name,m.id))
  picker.value=record?.id||''
 }).catch(err=>status(err.message))
 picker.onchange=async()=>{
  const id=picker.value
  picker.value=record?.id||''
  if((original!==JSON.stringify(entities)||picking&&target!==node.target)&&!confirm('Discard unapplied changes in this view?'))return
  modal.inert=true
  try{
   const next=id?await maps('open',{id}):null
   if(!modal.open)return
   modal.close()
   editMap(root,doc,node,save,maps,next,onProfile)
  }catch(err){status(err.message)}finally{modal.inert=false}
 }
 $('.cancel').onclick=()=>{if(!record||original===JSON.stringify(entities)||confirm('Discard unsaved map elements?'))modal.close()}
 modal.oncancel=event=>{
  if(record&&original!==JSON.stringify(entities)&&!confirm('Discard unsaved map elements?'))event.preventDefault()
 }
 modal.onclose=()=>modal.remove()
 for(const [key,label] of Object.entries(entityTypes)){
  if(record&&key!=='npc'&&key!=='sign')continue
  const b=action($('.palette'),'+ '+label,()=>{
   playing=pickingPoint=profile=null
   tool=tool===key?'':key
   for(const a of $('.palette').children)a.setAttribute('aria-pressed',String(a===b&&!!tool))
   status(tool?(key==='zone'?'Drag a rectangle or click for a default zone.':'Click walkable ground to place a '+label.toLowerCase()+'.'):'Select a marker to edit it.')
  })
 }
 let playing=null,pickingPoint=null,profile=null
 function library(actor,browseOnly=false){
  playing=pickingPoint=null;tool='';profile=null
  characterLibrary(modal,maps,{
   actor,browseOnly,
   place(data){
    profile=data;tool='npc'
    status('Click walkable ground to place '+data.name+'.')
   },
   link(e,saved){
    Object.assign(e,saved.profile,{profileId:saved.id})
    panel();status('Linked '+e.name+'. Save this placement to keep the link.')
   },
   updated(saved){
    for(const e of entities)if(e.profileId===saved.id)Object.assign(e,saved.profile)
    onProfile(saved);panel()
   }
  })
 }
 action($('.palette'),'Character library',()=>library())
 function previewWalk(actor){
  playing=playing?null:actor
  panel()
  if(!playing)return
  const start=performance.now()
  function tick(t){
   if(playing!==actor||!modal.open)return
   paint(t-start);requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
 }
 function paint(elapsed=0){
  const shown=playing?entities.map(e=>e===playing?walkFrame(e,elapsed):e):entities
  if(terrain){ctx.drawImage(terrain,0,0);base.drawEntities(ctx,record?shown:[...layout.characters||[],...layout.signs||[],...shown],true)}
  else base.drawCampus(ctx,shown,true)
  ctx.font='bold 10px system-ui';ctx.textAlign='center'
  sites.forEach(([x,y,w,h],i)=>{
   const a=x+w/2,b=y+13,name=title(places[i]),width=ctx.measureText(name).width+10
   ctx.fillStyle=target===places[i]?'#ffcf62':'#153830'
   ctx.fillRect(a-width/2,b-9,width,16)
   ctx.fillStyle=target===places[i]?'#153830':'#fff'
   ctx.fillText(name,a,b+3)
  })
  for(const [i,[x,y]] of doors.entries()){
   ctx.fillStyle=places[i]===target?'#ffcf62':'#fff9df'
   ctx.strokeStyle='#153830';ctx.lineWidth=1.5
   ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();ctx.stroke()
  }
  if(active?.walk){
   ctx.save();ctx.lineWidth=2;ctx.strokeStyle='#7535c6';ctx.setLineDash([5,3]);ctx.beginPath();ctx.moveTo(active.x,active.y)
   for(const p of active.walk.points)ctx.lineTo(p.x,p.y)
   if(active.walk.mode==='loop')ctx.closePath()
   ctx.stroke()
   active.walk.points.forEach((p,i)=>{
    ctx.fillStyle='#55238e';ctx.fillRect(p.x-7,p.y-7,14,14);ctx.fillStyle='white';ctx.fillText(i+1,p.x,p.y+4)
   })
   ctx.restore()
  }
  for(const e of shown){
   ctx.strokeStyle=e===active?'#fff':target===e.id?'#ffcc38':'#193831'
   ctx.lineWidth=e===active?3:1
   ctx.beginPath();ctx.arc(e.x,e.y,8,0,Math.PI*2);ctx.stroke()
  }
  if(drag?.start){
   ctx.strokeStyle='#5726bb';ctx.strokeRect(drag.start.x,drag.start.y,drag.end.x-drag.start.x,drag.end.y-drag.start.y)
  }
 }
 function panel(){
  const layers=$('.layers'),props=$('.props')
  layers.replaceChildren();props.replaceChildren()
  $('.mapTitle').textContent=picking?'Target · '+(entities.find(e=>e.id===target)?.name||title(target)):record?layout.name+' · Shared elements':doc.code+' · Map elements'
  for(const e of entities){
   const b=action(layers,entityTypes[e.type]+' · '+e.name,()=>{playing=pickingPoint=null;active=e;panel()})
   b.setAttribute('aria-pressed',String(active===e))
  }
  if(!active){
   props.textContent=record?'Choose + Sign or + Character, then click the map. These elements appear in every module using this map.':picking?'Click a building to select its entrance, or select a marker and use it as the target.':'Place a marker, then drag it to reposition. Open the map from an exploration card to assign a target.'
   paint();return
  }
  const e=active
  function field(key,label,type='text'){
   const l=document.createElement('label')
   l.textContent=label
   const input=document.createElement(type==='text'?'input':type)
   if(type==='select'){
    input.add(new Option('Entire module',''))
    for(const m of missions)input.add(new Option(m.id+' · '+m.speaker,m.id))
   }else input.maxLength=key==='name'?60:500
   input.value=e[key]
   input.oninput=()=>{
    e[key]=input.value
    if(key==='name'){
     layers.children[entities.indexOf(e)].textContent=entityTypes[e.type]+' · '+e.name
     if(target===e.id)$('.mapTitle').textContent='Target · '+e.name
    }
   }
   l.append(input);props.append(l)
  }
  if(e.profileId){
   const info=document.createElement('b')
   info.textContent=[e.name,e.designation||e.role,e.department].filter(Boolean).join(' · ')
   props.append(info)
   action(props,'Edit shared profile',()=>library(e))
   action(props,'Unlink character',()=>{delete e.profileId;delete e.continuePosition;panel()})
   if(!record){
    const label=document.createElement('label'),toggle=document.createElement('input')
    toggle.type='checkbox';toggle.checked=!!e.continuePosition
    toggle.onchange=()=>e.continuePosition=toggle.checked
    label.append(toggle,' Keep position from previous sequence');props.append(label)
   }
  }else{
   field('name','Name')
   if(e.type==='npc'){
    action(props,'Save to library',()=>library(e))
    action(props,'Link existing profile',()=>library(e,true))
   }
  }
  field('message','Interaction text','textarea')
  if(!record||e.type==='npc')activityEffects(props,'Interaction attributes',e)
  if(!record)field('scope','Visible during','select')
  if(e.type==='npc'){
   function changeWalk(route){
    playing=null;pickingPoint=null
    const issue=route&&walkIssue({...e,walk:route},clear)
    if(issue){status(issue);return}
    if(route)e.walk=route
    else delete e.walk
    panel();status('Apply or save the map to keep this animation.')
   }
   walkPanel(props,e,action,changeWalk,()=>{
    playing=null;tool='';pickingPoint=e;panel();status('Click a walkable destination. Add points to go around obstacles.')
   },()=>previewWalk(e),playing===e)

   const role=document.createElement('select'),label=document.createElement('label')
   label.textContent='Character type'
   for(const name of Object.keys(base.roles))role.add(new Option(name,name))
   role.value=e.role||'Employee'
   role.onchange=()=>{
    if(Object.hasOwn(base.roles,e.name)||/^Character [0-9]+$/.test(e.name))e.name=role.value
    e.role=role.value;panel()
   }
   label.append(role);if(!e.profileId)props.prepend(label)
   const note=document.createElement('small')
   note.textContent='Conversation choices · The first choice sets the score. Other replies can be read without scoring again.'
   props.append(note)
   for(const [i,t] of (e.topics||[]).entries()){
    for(const key of ['question','reply']){
     const label=document.createElement('label')
     label.textContent=(key==='question'?'Player choice ':'Character reply ')+(i+1)
     const input=document.createElement(key==='question'?'input':'textarea')
     input.maxLength=key==='question'?120:500
     input.value=t[key];input.oninput=()=>t[key]=input.value
     label.append(input);props.append(label)
    }
    activityEffects(props,'Choice '+(i+1)+' attributes',t)
    action(props,'Remove choice '+(i+1),()=>{e.topics.splice(i,1);panel()})
   }
   if((e.topics?.length||0)<8)action(props,'+ Conversation choice',()=>{
    (e.topics??=[]).push({question:'',reply:''});panel()
   })
  }
  if(e.type==='zone'){
   for(const [k,label] of [['w','Width'],['h','Height']]){
    const l=document.createElement('label'),slider=document.createElement('input')
    l.textContent=label;slider.type='range';slider.min=16;slider.max=k==='w'?width:height;slider.step=2;slider.value=e[k]
    slider.oninput=()=>{e[k]=Number(slider.value);paint()}
    l.append(slider);props.append(l)
   }
  }
  if(picking)action(props,'Use as target',()=>{target=e.id;panel();status('Target selected. Apply the map to update the mission.')})
  action(props,'Remove element',()=>{
   if(target===e.id||missions.some(m=>(m!==node&&m.target===e.id)||m.rules?.some(r=>r.target===e.id)))return status('Remove mission and rule links before removing this element.')
   entities.splice(entities.indexOf(e),1);active=null;panel()
  })
  paint()
 }
 function point(event){
  const r=canvas.getBoundingClientRect()
  return {x:2*Math.round((event.clientX-r.left)*width/2/r.width),y:2*Math.round((event.clientY-r.top)*height/2/r.height)}
 }
 canvas.onpointerdown=event=>{
  const p=point(event)
  canvas.setPointerCapture(event.pointerId)
  playing=null
  if(pickingPoint===active&&active){
   const walk=active.walk||{points:[],mode:'back',speed:32,pause:1}
   const next={...walk,points:[...walk.points,p]}
   const issue=walkIssue({...active,walk:next},clear)
   if(issue)return status(issue)
   active.walk=next;pickingPoint=null
   finish();return
  }
  pickingPoint=null
  if(tool==='zone'){drag={start:p,end:p};return}
  if(tool){
   if(entities.length>=60)return status('This module already has 60 elements.')
   const e={id:'map_'+crypto.randomUUID(),type:tool,name:entityTypes[tool]+' '+(entities.length+1),message:'',scope:'',...p}
   if(tool==='npc'){e.role='Employee';if(profile)Object.assign(e,profile);if(record)e.id='actor_'+crypto.randomUUID()}
   if(record&&tool==='sign')e.id='actor_sign-'+crypto.randomUUID()
   const error=placementError(e,entities,layout)
   if(error)return status(error)
   entities.push(e);active=e;finish();return
  }
  const door=doors.findIndex(([x,y])=>Math.hypot(x-p.x,y-p.y)<8)
  if(picking&&door>=0){target=places[door];active=null;panel();status('Selected '+title(target)+' entrance.');return}
  const hit=entities.find(e=>Math.hypot(e.x-p.x,e.y-p.y)<12)
   ||entities.find(e=>e.type==='zone'?Math.abs(e.x-p.x)<=e.w/2&&Math.abs(e.y-p.y)<=e.h/2:Math.abs(e.x-p.x)<10&&p.y<e.y&&p.y>=e.y-28)
  if(hit){
   active=hit;drag={p,x:hit.x,y:hit.y};panel();return
  }
  const i=sites.findIndex(([x,y,w,h])=>p.x>=x&&p.x<=x+w&&p.y>=y&&p.y<=y+h)
  if(i>=0&&picking){target=places[i];active=null;panel();status('Selected '+title(target)+' entrance.')}
 }
 function finish(){
  tool='';profile=null;drag=null
  for(const b of $('.palette').children)b.setAttribute('aria-pressed','false')
  panel();status('Drag to move. Select a marker to edit its properties.')
 }
 canvas.onpointermove=event=>{
  if(!drag)return
  const p=point(event)
  if(drag.start)drag.end=p
  else {active.x=drag.x+p.x-drag.p.x;active.y=drag.y+p.y-drag.p.y}
  paint()
 }
 canvas.onpointercancel=()=>{
  if(drag?.p)Object.assign(active,{x:drag.x,y:drag.y})
  finish()
 }
 canvas.onpointerup=()=>{
  if(!drag)return
  if(drag.start){
   const {start:a,end:b}=drag
   drag=null
   if(entities.length>=60)return status('This module already has 60 elements.')
   const e={id:'map_'+crypto.randomUUID(),type:'zone',name:'Zone '+(entities.length+1),scope:'',message:'',
    x:Math.round((a.x+b.x)/4)*2,y:Math.round((a.y+b.y)/4)*2,
    w:Math.max(16,Math.abs(a.x-b.x)||48),h:Math.max(16,Math.abs(a.y-b.y)||36)}
   const error=placementError(e,entities,layout)
   if(error){paint();return status(error)}
   entities.push(e);active=e
  }else{
   const error=placementError(active,entities,layout)
   if(error){canvas.onpointercancel();return status(error)}
  }
  finish()
 }
 $('.publish').onclick=async()=>{
  for(const e of entities){
   const error=placementError(e,entities,layout)
   if(!e.name.trim()||error){active=e;panel();return status(error||'Enter a name.')}
   if(e.scope&&!missions.some(m=>m.id===e.scope))return status('Update visibility for '+e.name+'.')
  }
  for(const e of entities){
   const labels=(e.topics||[]).map(t=>t.question.trim().toLowerCase())
   if(labels.some(v=>!v)||e.topics?.some(t=>!t.reply.trim()))return status('Complete every choice and reply for '+e.name+'.')
   if(new Set(labels).size!==labels.length)return status('Give each choice for '+e.name+' different text.')
  }
  for(const m of missions){
   if(m.remote)continue
   const id=m===node?target:m.target
   if(!places.includes(id)&&!entities.some(e=>e.id===id&&(!e.scope||e.scope===m.id)))
    return status('The target must be visible during '+m.id+'.')
  }
  if(record){
   const next={...layout,characters:entities.filter(e=>e.type==='npc'),signs:entities.filter(e=>e.type==='sign')}
   if(record.apply){record.apply(next);modal.close();return}
   modal.inert=true
   try{
    const result=await maps('save',{id:record.id,revision:record.revision,layout:next})
    record.revision=result.revision
    original=JSON.stringify(entities)
    status('Saved '+layout.name+' · Draft '+record.revision)
   }catch(err){status(err.message)}finally{modal.inert=false}
   return
  }
  save(entities,target);modal.close()
 }
 status(record?'Place a sign beside a road, or add a character. Select an element to edit its message.':'Choose a tool for mission elements. Switch to a map draft to edit permanent characters and signs.')
 modal.showModal();panel()
}
