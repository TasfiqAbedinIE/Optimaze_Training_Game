import * as base from './map.js'
import {campus} from './buildings.js'
import {campusCanvas} from './terrain.js'
import {activityEffects} from './activity-effects.js'

const kinds={say:'Show dialogue',walk:'Move character',wait:'Wait for player',hint:'Show objective',follow:'Follow character automatically',player:'Move player automatically',pause:'Wait for seconds',lock:'Lock movement',unlock:'Unlock movement',map:'Change map',score:'Apply attributes',next:'Start module'}
const spatial=['walk','follow','player','wait']
export const portals=d=>[...d?.buildings||[],...d?.zonePortals||[]].filter(b=>b.portal)
export function sequenceScene(doc,steps,index){
 let destination=doc.campus,layout=doc.campus?.layout,locked=false,hint='',trail=[],positions={}
 for(const s of steps.slice(0,index)){
  if(s.kind==='lock'||s.kind==='unlock')locked=s.kind==='lock'
  if(s.kind==='hint')hint=s.text
  if(s.kind==='walk'||s.kind==='follow')positions[s.actor]={x:s.x,y:s.y}
  if(s.kind==='map'){
   const p=portals(layout).find(b=>b.id===s.portal)?.portal
   destination=p
   layout=p&&doc.campus?.destinations?.[p.id+':'+p.revision]
   trail.push(s.portal);positions={}
  }
 }
 const entities=[...layout?.signs||[],...layout?.characters||[],...trail.length?[]:(doc.entities||[]).filter(e=>!e.scope)].map(e=>({...e,...positions[e.id]}))
 return {destination,layout,locked,hint,trail,positions,entities}
}
export function sequenceIssue(doc,steps=doc.sequence||[]){
 if(steps.length>32)return 'Use up to 32 steps.'
 for(const [i,s] of steps.entries()){
  const {layout,entities,locked}=sequenceScene(doc,steps,i)
  const prefix='Step '+(i+1)+' · '
  if(!kinds[s.kind])return prefix+'Choose an action.'
  if(['say','hint'].includes(s.kind)&&!s.text?.trim())return prefix+'Enter text.'
  if(s.kind==='pause'&&(!Number.isInteger(s.seconds)||s.seconds<1||s.seconds>300))return prefix+'Choose 1–300 seconds.'
  if(s.kind==='next'&&(!s.code||s.code===doc.code||i!==steps.length-1))return prefix+'Choose a different module as the final step.'
  if(s.kind==='wait'&&locked)return prefix+'Unlock movement before waiting for the player.'
  if(s.kind==='map'&&!portals(layout).some(b=>b.id===s.portal))return prefix+'Choose a linked destination.'
  if(!spatial.includes(s.kind))continue
  const world=layout?campus(layout):base
  if(!Number.isInteger(s.x)||!Number.isInteger(s.y)||!world.clear(s.x,s.y))return prefix+'Click walkable ground on the map.'
  if(['walk','follow'].includes(s.kind)){
   const actor=entities.find(e=>e.id===s.actor&&e.type==='npc')
   if(!actor)return prefix+'Choose a character visible for the entire module.'
   if(Math.hypot(actor.x-s.x,actor.y-s.y)>4&&!world.route(actor.x,actor.y,s.x,s.y).length)return prefix+'No clear route from '+actor.name+'.'
  }
 }
}
export function sequenceEditor(root,doc,stories,maps,apply){
 const steps=structuredClone(doc.sequence||[])
 let index=0
 const modal=document.createElement('dialog')
 modal.className='sequenceEditor'
 modal.innerHTML=`<div class="seqHead"><h2>Completion sequence</h2><button class="preset">Follow a character</button></div>
 <p>Runs after any successful ending. Each walk finishes before the next step. Leave empty for normal completion.</p>
 <div class="seqColumns"><div><div class="seqList"></div><label>Add action<select aria-label="Add action"></select></label><button class="append">+ Add step</button></div>
 <div class="seqForm"></div></div>
 <p role="status"></p><footer><button class="cancel">Cancel</button><button class="publish">Apply sequence</button></footer>`
 root.append(modal)
 const find=q=>modal.querySelector(q),list=find('.seqList'),form=find('.seqForm'),choose=find('select')
 const status=t=>find('[role=status]').textContent=t
 function add(parent,tag,text){
  const el=document.createElement(tag);el.textContent=text||'';parent.append(el);return el
 }
 function button(parent,text,fn){const b=add(parent,'button',text);b.onclick=fn;return b}
 for(const [key,name] of Object.entries(kinds))choose.add(new Option(name,key))
 const modules=stories.filter(a=>a.code!==doc.code&&(!a.startEvent?.after||a.startEvent.after===doc.code)).map(a=>[a.code,a.code+' · '+a.title])
 function insert(kind){
  const item={kind}
  if(kind==='pause')item.seconds=2
  if(spatial.includes(kind)){
   if(kind==='wait')Object.assign(item,{w:32,h:32})
   else item.speed=48
  }
  index=steps.length
  if(steps.at(-1)?.kind==='next'&&kind!=='next')index--
  steps.splice(index,0,item);return item
 }
 find('.append').onclick=()=>{if(steps.length>=32)return status('Limit of 32 steps.');insert(choose.value);render()}
 find('.preset').onclick=()=>{
  if(steps.length&&!confirm('Replace the draft steps with a guided walk?'))return
  steps.length=0
  const npc=sequenceScene(doc,[],0).entities.find(e=>e.type==='npc')
  Object.assign(insert('say'),{speaker:npc?.name||'',text:'Follow me, please.'})
  insert('lock')
  insert('walk').actor=npc?.id
  insert('unlock')
  insert('hint').text='Walk to the marked destination.'
  insert('wait')
  insert('next').code=modules[0]?.[0]
  index=2;render()
 }
 function render(){
  status('');list.replaceChildren();form.replaceChildren()
  steps.forEach((step,i)=>{
   const b=button(list,(i+1)+' · '+kinds[step.kind],()=>{index=i;render()})
   b.setAttribute('aria-pressed',String(i===index))
  })
  const s=steps[index]
  if(!s){add(form,'p','Choose an action or use Follow a character to build a guided walk.');return}
  const {layout,entities,trail,destination}=sequenceScene(doc,steps,index)
  if(trail.length&&!layout&&destination){
   status('Loading linked layout…')
   maps('version',{id:destination.id,version:destination.revision}).then(({layout})=>{
    if(!modal.open||steps[index]!==s)return
    if(!layout)throw Error('Linked map unavailable.')
    const cache=doc.campus.destinations??={}
    cache[destination.id+':'+destination.revision]=layout
    render()
   }).catch(error=>status(error.message))
   return
  }
  const actions=add(form,'div');actions.className='row'
  add(actions,'b',kinds[s.kind])
  for(const [name,delta] of [['Move up',-1],['Move down',1]])button(actions,name,()=>{
   steps.splice(index,1);index+=delta;steps.splice(index,0,s);render()
  }).disabled=!steps[index+delta]
  button(actions,'Remove step',()=>{steps.splice(index,1);index=Math.max(0,index-1);render()})
  function field(name,key,options,type='text'){
   const label=add(form,'label',name),el=add(label,options?'select':type==='textarea'?'textarea':'input')
   el.setAttribute('aria-label',name)
   if(options){
    el.add(new Option('Choose…',''))
    for(const [value,title] of options)el.add(new Option(title,value))
   }else{
    if(type!=='textarea')el.type=type
    el.maxLength=500
   }
   el.value=s[key]??''
   el.oninput=()=>{s[key]=type==='number'||key==='speed'?Number(el.value):el.value}
   return el
  }
  if(s.kind==='say')field('Speaker','speaker')
  if(['say','hint'].includes(s.kind))field('Text','text',null,'textarea')
  if(s.kind==='pause')field('Seconds','seconds',null,'number')
  if(s.kind==='score')activityEffects(form,'Attribute changes',s).open=true
  if(s.kind==='next'){
   field('Next module','code',modules)
   add(form,'small','Use Automatic on the next module for immediate dialogue. Other start triggers still apply.')
  }
  if(s.kind==='map'){
   field('Portal','portal',portals(layout).map(b=>[b.id,(b.name||'Zone')+' → '+b.portal.name+' v'+b.portal.revision]))
   add(form,'small','Uses a published portal and its arrival point. Continue with characters placed on that map.')
  }
  if(!spatial.includes(s.kind))return
  if(trail.length&&!layout){status('Choose the earlier map link first.');return}
  if(['walk','follow'].includes(s.kind)){
   const npcs=entities.filter(e=>e.type==='npc')
   field('Character','actor',npcs.map(e=>[e.id,e.name])).onchange=render
   if(!npcs.length)add(form,'p','Add a character in Map editor with Entire module visibility.')
  }
  if(s.kind!=='wait')field('Speed','speed',[16,32,48,64,96].map(n=>[n,n+' px/s']))
  const zones=entities.filter(e=>e.type==='zone')
  const target=add(form,'label','Destination'),sel=add(target,'select')
  sel.add(new Option('Click on map',''))
  for(const z of zones)sel.add(new Option(z.name,z.id))
  const prior=steps.slice(0,index).reverse().find(a=>['walk','follow','map'].includes(a.kind))
  if(prior?.x!=null)sel.add(new Option('Previous character destination','previous'))
  function pick(x,y,z){
   const same=point=>point?.x===s.x&&point?.y===s.y
   const linked=steps.slice(index+1).find(a=>spatial.includes(a.kind)||a.kind==='map')
   if(s.kind==='walk'&&linked?.kind==='wait'&&same(linked))Object.assign(linked,{x,y,w:z?.w||32,h:z?.h||32})
   Object.assign(s,{x,y})
   if(s.kind==='wait')Object.assign(s,{w:z?.w||32,h:z?.h||32})
   render()
  }
  sel.onchange=()=>{const z=sel.value==='previous'?prior:zones.find(e=>e.id===sel.value);if(z)pick(z.x,z.y,z)}
  add(form,'small',(layout?.name||'Default campus')+' · '+(s.x==null?'Click a destination':s.x+', '+s.y)+(s.kind==='wait'?' · '+s.w+' × '+s.h+' px':''))
  const canvas=add(form,'canvas'),ctx=canvas.getContext('2d')
  canvas.width=layout?layout.width*16:600;canvas.height=layout?layout.height*16:360
  canvas.setAttribute('aria-label','Sequence destination')
  const terrain=layout&&campusCanvas(layout,draw)
  function draw(){
   if(terrain){ctx.drawImage(terrain,0,0);base.drawEntities(ctx,entities,true)}
   else base.drawCampus(ctx,entities,true)
   if(s.x==null)return
   const actor=entities.find(e=>e.id===s.actor)
   if(actor){
    const world=layout?campus(layout):base
    ctx.beginPath();ctx.moveTo(actor.x,actor.y)
    for(const [x,y] of world.route(actor.x,actor.y,s.x,s.y).reverse())ctx.lineTo(x,y)
    ctx.strokeStyle='#036550';ctx.lineWidth=4;ctx.stroke()
   }
   ctx.strokeStyle='#b24110';ctx.lineWidth=3;ctx.fillStyle='#ffcf6266'
   const w=s.w||18,h=s.h||18
   ctx.fillRect(s.x-w/2,s.y-h/2,w,h);ctx.strokeRect(s.x-w/2,s.y-h/2,w,h)
  }
  canvas.onclick=e=>{
   const r=canvas.getBoundingClientRect(),snap=v=>Math.round(v/4)*4
   pick(snap((e.clientX-r.left)*canvas.width/r.width),snap((e.clientY-r.top)*canvas.height/r.height))
  }
  draw()
 }
 find('.cancel').onclick=()=>modal.close()
 find('.publish').onclick=()=>{
  const error=sequenceIssue(doc,steps)
  if(error)return status(error)
  apply(steps);modal.close()
 }
 modal.onclose=()=>modal.remove()
 modal.showModal();render()
}
