import {destinationFields,destinations,matchesRoute} from './cross-map.js'
import {sequenceEditor,sequenceIssue} from './sequence-editor.js'
import {activityEffects} from './activity-effects.js'
import {starts,startPanel,startIssue} from './start-events.js'
import {responseTypes,configureResponse,authorResponse,responseIssue,responseForm,previewChoice} from './responses.js'
import {buildingList,hasBuilding,advance,available,attributes,blankScores,countdown,gameDuration,destination,visibleEntities} from './story.js'
import {editMap,placementError} from './map-editor.js'
import {openBuilder} from './map-builder.js'
import {validateInteractions,simulate,objectives,targetName} from './interactions.js'
import './editor.css'

const kinds=['question','dialogue','condition','complete','game_over','exploration']
const newChoice=(i=1)=>({id:'a'+i,answer:'',next:'',effects:blankScores(0),conditions:{},delaySeconds:0})
const newNode=id=>({id,type:'question',speaker:'Guard',text:'',nextModule:'',choices:[newChoice(),newChoice(2)]})
function validate(d){
 const issue=sequenceIssue(d)||startIssue(d)||validateInteractions(d)
 if(issue)return issue
 if(!/^D[1-9]\d*M[1-9]\d*$/.test(d.code))return 'Use a module code like D1M2.'
 if(!d.title.trim()||!d.location.trim())return 'Enter a module title and location.'
 const seen=new Set(),stack=new Set()
 function visit(id){
  if(stack.has(id))throw Error('Loop at '+id+'. Connect this path to an ending.')
  if(seen.has(id))return
  const n=d.nodes.find(n=>n.id===id)
  if(!n)throw Error('Choose a target for each connection.')
  if(n.type==='exploration'&&(!(n.remote||hasBuilding(d,n.target)||destination(d,n))||!n.speaker.trim()))throw Error('Choose a visible target and mission title for '+id+'.')
  const error=responseIssue(n)
  if(error)throw Error(n.id+' · '+error)
  if(!n.text.trim())throw Error('Enter dialogue for '+id+'.')
  if(n.choices.length&&!n.choices.some(c=>!Object.keys(c.conditions).length))throw Error(id+' needs an option without requirements.')
  if(n.type==='condition'&&Object.keys(n.choices.at(-1).conditions).length)throw Error('Leave the last route unconditional in '+id+'.')
  if(n.type==='condition'&&n.choices.slice(0,-1).some(c=>!Object.keys(c.conditions).length))throw Error('Set minimum scores for every route except the last in '+id+'.')
  seen.add(id);stack.add(id)
  for(const c of n.choices){
   if(!Number.isInteger(c.delaySeconds)||c.delaySeconds<0||c.delaySeconds>86400)throw Error('Use a whole number of seconds from 0 to 86400 in '+id+'.')
   if(!c.answer.trim()||!c.next)throw Error('Finish all answers and links in '+id+'.')
   visit(c.next)
  }
  stack.delete(id)
 }
 for(const e of d.entities||[])if(e.scope&&!d.nodes.some(n=>n.id===e.scope&&n.type==='exploration'))return 'Update map visibility for '+e.name+'.'
 try{visit(d.start)}catch(e){return e.message}
 const orphan=d.nodes.find(n=>!seen.has(n.id))
 if(orphan)return 'Connect or remove unused node '+orphan.id+'.'
}
export function openEditor(stories,publish,exit,maps,submissions,reloadStories){
 const root=document.createElement('dialog')
 root.id='studio'
 document.body.append(root)
 let doc,selected,dirty=false,writing=false,changed=false
 function el(parent,tag,text='',cls=''){
  const e=document.createElement(tag)
  e.className=cls;e.textContent=text;parent.append(e)
  return e
 }
 const div=(p,cls)=>el(p,'div','',cls)
 function btn(p,text,fn,cls){
  const b=el(p,'button',text,cls)
  b.onclick=fn
  return b
 }
 function field(p,label,value,set,options,kind='text'){
  const l=el(p,'label',label)
  const e=el(l,options?'select':kind==='textarea'?'textarea':'input')
  e.setAttribute('aria-label',label)
  if(options)for(const o of options){
   const [key,title]=Array.isArray(o)?o:[o,o]
   el(e,'option',title).value=key
  }
  else if(kind!=='textarea')e.type=kind
  e.value=value
  e.oninput=()=>{
   dirty=true;message.textContent='Unpublished changes'
   set(e.value)
   graph()
  }
  return e
 }
 const bar=div(root,'studioBar')
 el(bar,'strong','Story editor')
 const picker=el(bar,'select')
 picker.setAttribute('aria-label','Module')
 const discard=()=>!dirty||confirm('Discard unpublished changes?')
 picker.onchange=()=>{
  if(discard())load(stories.find(s=>s.code===picker.value))
  else picker.value=doc.code
 }
 btn(bar,'New module',()=>{
  if(!discard())return
  let i=2
  while(stories.some(s=>s.code==='D1M'+i))i++
  load({code:'D1M'+i,title:'',location:'',revision:0,start:'n1',nodes:[newNode('n1')]})
  dirty=true
 })
 btn(bar,'+ Node',()=>add())
 btn(bar,'Map editor',openMap)
 btn(bar,'Map builder',()=>openBuilder(root,async(action,payload)=>{
  const result=await maps(action,payload)
  if(action==='publish'&&reloadStories){
   changed=true
   try{
    const previous=stories.find(s=>s.code===doc.code)
    const fresh=await reloadStories()
    const updated=fresh.find(s=>s.code===doc.code)
    if(updated&&previous&&updated.revision===doc.revision){
     if(doc.campus?.id===previous.campus?.id&&doc.campus?.revision===previous.campus?.revision&&
        doc.campus?.pinned===previous.campus?.pinned)doc.campus=updated.campus
     for(const n of doc.nodes){
      if(n.remote&&JSON.stringify(n.remote)===JSON.stringify(previous.nodes.find(a=>a.id===n.id)?.remote))
       n.remote=updated.nodes.find(a=>a.id===n.id).remote
     }
    }
    stories=fresh
    render()
   }catch{message.textContent='Map published. Reopen Story editor to refresh the map list.'}
  }
  return result
 }))
 btn(bar,'Responses',async()=>{
  const modal=el(root,'dialog','','trial')
  modal.onclose=()=>modal.remove()
  btn(modal,'Close responses',()=>modal.close())
  el(modal,'h2',doc.code+' · Responses')
  const status=el(modal,'p','Loading…')
  modal.showModal()
  try{
   const {rows}=await submissions(doc.code)
   status.textContent=rows.length?'Latest '+rows.length+' submissions':'No submissions yet.'
   for(const item of rows){
    const row=div(modal,'option')
    el(row,'b',item.player+' · '+item.node+' · v'+item.revision)
    el(row,'p',new Date(item.created).toLocaleString()+(item.correct==null?'':item.correct?' · Correct':' · Incorrect'))
    el(row,'strong',item.prompt)
    item.labels.forEach((label,i)=>el(row,'p',label+' — '+(item.answers[i]||'Skipped')))
   }
  }catch(err){status.textContent=err.message}
 })
 btn(bar,'Preview',preview)
 btn(bar,'Publish',async()=>{
  if(!stories.some(s=>s.interactions)&&(doc.nodes.some(n=>n.rules?.length)||doc.entities?.some(e=>e.topics?.length))){
   message.textContent='Reopen the editor after applying interactions.sql.'
   return
  }
  if(doc.entities?.length&&!stories.some(s=>Array.isArray(s.entities))){
   message.textContent='Map publishing requires map-editor.sql. Apply the migration and reopen the editor.'
   return
  }
  if(!check()||writing||!confirm('Publish '+doc.code+' to the live game?'))return
  writing=true;root.inert=true;message.textContent='Publishing…'
  try{
   const result=await publish(doc)
   if(doc.sequence?.length&&!result.find(s=>s.code===doc.code)?.sequence?.length)throw Error('Apply sequences.sql before publishing.')
   if(doc.entities?.length&&!result.find(s=>s.code===doc.code)?.entities)throw Error('Map support is missing. Apply map-editor.sql before publishing.')
   stories=result
   changed=true
   load(stories.find(s=>s.code===doc.code))
   message.textContent='Published · Revision '+doc.revision
  }catch(e){message.textContent='Publish failed. Check your session and module links. Reopen if another revision was published. '+e.message}
  finally{writing=false;root.inert=false}
 },'publish')
 function close(){
  if(writing||!discard())return
  root.close();root.remove()
  if(changed)exit()
 }
 btn(bar,'Close editor',close)
 root.oncancel=e=>{e.preventDefault();close()}
 const meta=div(root,'metadata')
 const work=div(root,'work'),viewport=div(work,'viewport'),board=div(viewport,'board'),side=div(work,'inspector')
 const message=el(root,'footer')
 message.setAttribute('role','status')
 function check(){
  for(const e of doc.entities||[]){
   const error=placementError(e,doc.entities,doc.campus?.layout)
   if(error){message.textContent=e.name+' · '+error;return false}
  }
  for(const {remote:r} of doc.nodes){
   if(!r)continue
   if(!destinations(doc,stories).some(a=>a.route.map===r.map&&a.route.revision===r.revision&&matchesRoute(r,a.route.parent,a.route.trail))||
      (r.kind==='zone'?!Number.isInteger(r.x):!r.id)){
    message.textContent='Select a reachable destination and target for '+r.name
    return false
   }
  }
  const issue=validate(doc)
  if(issue){message.textContent=issue;return false}
  return true
 }
 function load(s){
  doc=structuredClone(s)
  selected=doc.start;dirty=false
  picker.replaceChildren()
  for(const story of stories)el(picker,'option',story.code+' · '+story.title).value=story.code
  if(!doc.revision)el(picker,'option','New module').value=doc.code
  picker.value=doc.code
  message.textContent='Revision '+doc.revision+' · Select a card to edit its dialogue and routes.'
  render()
  viewport.scrollTo(0,0)
 }
 function setTarget(n,id){
  delete n.remote
  const entity=doc.entities?.find(e=>e.id===id)
  const label=targetName(doc,id)
  if(n.speaker==='Find '+targetName(doc,n.target)+' Building'||n.speaker===n.autoTitle){
   n.speaker=!id?'Choose a destination':entity?'Find '+label:'Find '+label+' Building'
   n.autoTitle=n.speaker
  }
  if(n.text==='Walk to the building and enter at the door.'||n.text===n.autoText){
   n.text=entity?(entity.type==='zone'?'Walk into '+label+'.':'Approach '+label+' and press E.'):'Walk to the building and enter at the door.'
   n.autoText=n.text
  }
  n.target=id;n.choices[0].answer=(entity?'Reach ':'Enter ')+label
 }
 async function chooseCampus(){
  const modal=el(root,'dialog','','trial')
  modal.onclose=()=>modal.remove()
  modal.showModal()
  el(modal,'h2','Assign campus')
  el(modal,'p','Latest published keeps this module up to date. Choose a pinned version to keep a specific layout.')
  function apply(campus){
   const previous=buildingList(doc)
   doc.campus=campus
   const list=buildingList(doc)
   const remap=id=>{
    const old=previous.find(b=>b.id===id)
    if(!old||list.some(b=>b.id===id))return id
    return list.find(b=>b.name.toLowerCase()===old.name.toLowerCase())?.id||id
   }
   for(const n of doc.nodes)if(n.type==='exploration'){
    const id=remap(n.target)
    if(hasBuilding(doc,id))setTarget(n,id)
    for(const rule of n.rules||[])rule.target=remap(rule.target)
   }
   dirty=true;render();modal.close()
   message.textContent='Campus changed in draft. Check the Map editor for misplaced markers.'
  }
  btn(modal,'Use default campus',()=>apply(null))
  const box=div(modal,'')
  btn(modal,'Cancel',()=>modal.close())
  try{
   const list=(await maps('list',{})).maps.filter(m=>m.published)
   if(!list.length)el(box,'p','Publish a layout in Map builder first.')
   const versionButton=(m,v,parent,pinned=false)=>btn(parent,m.name+(pinned?' · Pin v':' · Latest v')+v,async()=>{
    modal.inert=true
    try{
     const rec=await maps('version',{id:m.id,version:v,resolveLinks:true})
     const links={}
     const queue=[rec.layout]
     for(const layout of queue){
      for(const {portal:p} of [...layout.buildings||[],...layout.zonePortals||[]]){
       if(!p||links[p.id+':'+p.revision])continue
       const child=await maps('version',{id:p.id,version:p.revision,resolveLinks:true})
       links[p.id+':'+p.revision]=child.layout
       queue.push(child.layout)
      }
     }
     if(modal.open)apply({id:m.id,revision:v,pinned,layout:rec.layout,destinations:links})
    }catch(err){el(box,'p',err.message)}finally{modal.inert=false}
   })
   for(const m of list){
    const row=div(box,'')
    versionButton(m,m.published,row)
    {
     const older=btn(row,'Pin a version',async()=>{
      older.disabled=true
      try{
       const {versions}=await maps('open',{id:m.id})
       older.remove()
       for(const v of versions)versionButton(m,v,row,true)
      }catch(err){older.disabled=false;el(row,'p',err.message)}
     })
    }
   }
  }catch(err){el(box,'p',err.message)}
 }
 function openMap(){
  const n=doc.nodes.find(n=>n.id===selected)
  editMap(root,doc,n,(entities,target)=>{
   doc.entities=entities
   if(target&&target!==n.target)setTarget(n,target)
   dirty=true;message.textContent='Map updated in draft · Publish to save the module.'
   render()
  },maps,null,saved=>{
   changed=true
   for(const module of [...stories,doc]){
    const maps=[module.campus?.layout,...Object.values(module.campus?.destinations||{})]
    for(const e of [...module.entities||[],...maps.flatMap(m=>m?.characters||[])]){
     if(e.profileId===saved.id)Object.assign(e,saved.profile)
    }
   }
  })
 }
 function render(){
  meta.replaceChildren()
  field(meta,'Module',doc.code,v=>doc.code=v.trim().toUpperCase()).disabled=!!doc.revision
  field(meta,'Title',doc.title,v=>doc.title=v)
  const assign=btn(meta,doc.campus?doc.campus.layout.name+(doc.campus.pinned?' · Pinned v':' · Latest v')+doc.campus.revision:'Default campus',chooseCampus)
  assign.setAttribute('aria-label','Assign campus')
  field(meta,'Location',doc.location,v=>doc.location=v)
  field(meta,'Start node',doc.start,v=>doc.start=v,doc.nodes.filter(n=>['question','dialogue'].includes(n.type)).map(n=>n.id))
  const trigger=btn(meta,'Start · '+starts[doc.startEvent?.kind||'auto'],()=>startPanel(root,doc,stories,event=>{
   doc.startEvent=event;dirty=true;message.textContent='Start trigger updated. Publish the module to save.';render()
  }))
  trigger.setAttribute('aria-label','Module start trigger')
  btn(meta,'Sequence'+(doc.sequence?.length?' · '+doc.sequence.length:''),()=>sequenceEditor(root,doc,stories,maps,steps=>{
   doc.sequence=steps;dirty=true;message.textContent='Sequence updated. Publish this module to save.';render()
  })).setAttribute('aria-label','Completion sequence')
  inspect();graph()
 }
 function add(from,explore=false){
  let i=1
  while(doc.nodes.some(n=>n.id==='n'+i))i++
  const n=newNode('n'+i)
  n.speaker=doc.nodes.find(n=>n.id===selected).speaker
  if(explore)Object.assign(n,{
   type:'exploration',speaker:'Find HR Building',target:'HR',
   text:'Walk to the building and enter at the door.',
   choices:[{...newChoice(),answer:'Enter HR',next:from.next}]
  })
  if(explore&&doc.campus)setTarget(n,buildingList(doc)[0]?.id||'')
  if(from)from.next=n.id
  selected=n.id;doc.nodes.push(n);dirty=true
  render()
  board.querySelector('.selected').scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function graph(){
  board.replaceChildren()
  const coords=new Map(),depth=new Map([[doc.start,0]]),rows=[]
  for(let pass=0;pass<doc.nodes.length;pass++){
   let moved=false
   for(const n of doc.nodes)if(depth.has(n.id))for(const c of n.choices){
    if(c.next&&(depth.get(c.next)??-1)<=depth.get(n.id)){
     depth.set(c.next,Math.min(depth.get(n.id)+1,doc.nodes.length))
     moved=true
    }
   }
   if(!moved)break
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  board.append(svg)
  let width=0,height=0
  for(const n of doc.nodes){
   const col=depth.get(n.id)??0
   const row=rows[col]||0
   rows[col]=row+1
   const x=24+col*262,y=26+row*152
   width=Math.max(width,x+230);height=Math.max(height,y+150)
   coords.set(n.id,{x,y})
   const b=btn(board,'',()=>{selected=n.id;inspect();graph()},'card '+n.type+(selected===n.id?' selected':''))
   b.style.left=x+'px';b.style.top=y+'px'
   el(b,'small',(n.id===doc.start?'START · ':'')+n.id+' / '+(responseTypes[n.response?.kind]||n.type))
   el(b,'span',n.text||'Write dialogue…')
   el(b,'small',n.choices.length?n.choices.map(c=>(c.next||'?')+(c.delaySeconds?' ('+c.delaySeconds+'s)':'')).join(' · '):n.nextModule||'End')
  }
  board.style.width=width+'px';board.style.height=height+'px'
  svg.setAttribute('width',width);svg.setAttribute('height',height)
  for(const n of doc.nodes)n.choices.forEach((c,i)=>{
   const dest=coords.get(c.next)
   if(!dest)return
   const {x,y}=coords.get(n.id),a=x+202,b=y+28+i*72/n.choices.length,d=dest.y+59
   const line=document.createElementNS(svg.namespaceURI,'path')
   line.setAttribute('d','M'+a+' '+b+' C'+(a+42)+' '+b+' '+(dest.x-42)+' '+d+' '+dest.x+' '+d+' m-7 -5 l7 5 -7 5')
   line.setAttribute('stroke',selected===n.id?'#da8225':'#689a91')
   svg.append(line)
  })
 }
 function rulesPanel(n){
  const options=[...buildingList(doc).map(b=>[b.id,b.name]),...visibleEntities(doc,n.id).map(e=>[e.id,e.name])]
  const box=div(side,'rules')
  el(box,'h4','Objectives and item rules')
  el(box,'p','Required tasks must be done before the final target. Use the same item name to carry it between missions.')
  const list=el(box,'datalist');list.id='itemNames'
  for(const item of new Set([...stories,doc].flatMap(s=>s.nodes.flatMap(a=>a.rules?.map(r=>r.give)||[])).filter(Boolean)))el(list,'option',item).value=item
  const refresh=()=>{dirty=true;message.textContent='Unpublished changes';box.remove();rulesPanel(n)}
  for(const [i,r] of (n.rules||[]).entries()){
   const block=div(box,'option')
   field(block,'When interacting with',r.target,v=>{
    if(r.label==='Visit '+targetName(doc,r.target))r.label='Visit '+targetName(doc,v)
    r.target=v;if(v===n.target)r.required=true
    refresh()
   },options)
   field(block,'Objective',r.label,v=>r.label=v).maxLength=100
   if(r.target===n.target)el(block,'b','Final target')
   else field(block,'Completion',r.required?'Required':'Optional',v=>r.required=v==='Required',['Required','Optional'])
   for(const [key,label] of [['need','Requires item'],['give','Give item']]){
    const input=field(block,label,r[key],v=>r[key]=v.trim())
    input.maxLength=60;input.placeholder='None';input.setAttribute('list',list.id)
    input.onchange=()=>{
     input.value=r[key]
     if(key==='give'&&r.give&&!Array.from(list.options).some(o=>o.value===r.give))el(list,'option',r.give).value=r.give
    }
   }
   field(block,'Missing item message',r.blocked,v=>r.blocked=v).maxLength=300
   if(r.target!==n.target)activityEffects(block,'Objective attributes',r,effects=>{
    r.effects=effects;dirty=true;message.textContent='Unpublished changes'
   })
   else el(block,'small','Set final target attributes under Score changes above.')
   btn(block,'Remove rule',()=>{n.rules.splice(i,1);refresh()})
  }
  btn(box,'+ Interaction rule',()=>{
   const ids=options.map(o=>Array.isArray(o)?o[0]:o)
   const target=(n.remote?ids:[n.target,...ids]).find(id=>!n.rules?.some(r=>r.target===id))
   if(!target||n.rules?.length>=32)return message.textContent='No more targets available for this mission.'
   ;(n.rules??=[]).push({target,label:'Visit '+targetName(doc,target),required:true,need:'',give:'',blocked:''})
   refresh();side.scrollTop=side.scrollHeight
  })
 }
 function inspect(){
  side.replaceChildren();side.scrollTop=0
  const n=doc.nodes.find(n=>n.id===selected)
  const title=div(side,'row')
  el(title,'b','Node · '+n.id)
  if(n.id!==doc.start)btn(title,'Delete node',()=>{
   if(!confirm('Delete '+n.id+' and disconnect incoming links?'))return
   doc.nodes=doc.nodes.filter(a=>a!==n)
   for(const a of doc.nodes)for(const c of a.choices)if(c.next===n.id)c.next=''
   dirty=true;selected=doc.start;render()
  })
  const pair=div(side,'pair')
  field(pair,'Type',n.response?.kind||n.type,v=>{
   delete n.response
   n.type=v;n.nextModule=''
   delete n.remote
   delete n.target
   delete n.rules
   if(responseTypes[v])configureResponse(n,v,newChoice)
   else if(v==='exploration'){
    n.target='HR';n.speaker='Find HR Building'
    n.choices=[{...newChoice(),answer:'Enter HR',next:n.choices[0]?.next||''}]
    if(doc.campus)setTarget(n,buildingList(doc)[0]?.id||'')
   }else if(['complete','game_over'].includes(v))n.choices=[]
   else if(v==='dialogue')n.choices=[{...newChoice(),answer:'Continue',next:n.choices[0]?.next||''}]
   else while(n.choices.length<2)n.choices.push(newChoice(n.choices.length+1))
   render()
  },[...(n.id===doc.start?kinds.slice(0,2):kinds),...Object.entries(responseTypes)])
  const mission=n.type==='exploration'
  if(mission&&!destinationFields({side,doc,n,stories,field,el,btn,
   refresh:()=>{dirty=true;inspect()},local:()=>{setTarget(n,buildingList(doc)[0]?.id||'');inspect()}})){
   if(!hasBuilding(doc,n.target)&&!destination(doc,n))el(side,'p','Missing target. Choose a building or marker on this campus.')
   field(side,'Mission target',n.target,v=>{setTarget(n,v);inspect()},[...buildingList(doc).map(b=>[b.id,b.name]),...visibleEntities(doc,n.id).map(e=>[e.id,e.name])])
   btn(side,'Pick on map',openMap)
   el(side,'p',destination(doc,n)?.type==='zone'?'Walking into the zone advances this mission.':'Approach the target and press E.')
  }
  field(pair,mission?'Mission title':'Speaker',n.speaker,v=>n.speaker=v)
  field(side,mission?'Mission instructions':n.type==='condition'?'Internal routing note':n.response?'Prompt':'Dialogue',n.text,v=>n.text=v,null,'textarea')
  if(n.response){
   const box=div(side,'rules')
   el(box,'h4',responseTypes[n.response.kind])
   authorResponse(n,{box,el,field,btn,newChoice,refresh:()=>{
    const top=side.scrollTop
    dirty=true;render();side.scrollTop=top
   }})
  }
  if(n.type==='complete')field(side,'Offer next module',n.nextModule,v=>n.nextModule=v,[['','End here'],...stories.filter(s=>s.code!==doc.code).map(s=>s.code)])
  if(n.type==='condition')el(side,'p','First matching route wins. Leave the final route unconditional.')
  n.choices.forEach((c,i)=>{
   const block=div(side,'option'),head=div(block,'row')
   el(head,'b',n.response?c.answer:(n.type==='condition'?'Route ':'Choice ')+(i+1))
   if(n.choices.length>2)btn(head,'Remove',()=>{n.choices.splice(i,1);dirty=true;render()})
   if(!mission&&!n.response)field(block,n.type==='condition'?'Route label':'Answer',c.answer,v=>c.answer=v)
   field(block,mission?'On arrival':'Go to',c.next,v=>c.next=v,[['','Select node'],...doc.nodes.filter(a=>a!==n).map(a=>[a.id,a.id+' · '+a.text.slice(0,30)])])
   btn(block,'+ Create linked node',()=>add(c))
   btn(block,'+ Insert exploration',()=>add(c,true))
   const delay=field(block,'Delay before next dialogue (real seconds)',c.delaySeconds??0,v=>c.delaySeconds=v===''?0:Number(v),null,'number')
   delay.min=0;delay.max=86400;delay.step=1
   const hint=el(block,'small')
   function conversion(){
    hint.textContent=(delay.validity.valid?(c.delaySeconds?gameDuration(c.delaySeconds):'Immediate'):'Enter 0–86400 whole seconds')+' · 5 real seconds = 1 game minute. Includes ending dialogue.'
   }
   delay.addEventListener('input',conversion)
   conversion()
   function numbers(p,obj,optional){
    const box=div(p,'numbers')
    for(const k of attributes){
     const input=field(box,k,obj[k]??(optional?'':0),v=>{
      if(optional&&!v)delete obj[k]
      else obj[k]=Math.max(-9999,Math.min(9999,Math.trunc(Number(v))))
     },null,'number')
     input.placeholder='Any'
     input.onchange=()=>input.value=obj[k]??''
    }
   }
   el(block,'h4','Score changes')
   numbers(block,c.effects,false)
   if(!mission&&!n.response&&n.type!=='dialogue'){
    const details=el(block,'details')
    details.open=!!Object.keys(c.conditions).length
    el(details,'summary','Minimum scores to unlock')
    numbers(details,c.conditions,true)
   }
  })
  if(!n.response&&['dialogue','question','condition'].includes(n.type))btn(side,'+ Choice',()=>{
   if(n.type==='dialogue')n.type='question'
   let i=1
   while(n.choices.some(c=>c.id==='a'+i))i++
   n.choices.push(newChoice(i));dirty=true;render();side.scrollTop=side.scrollHeight
  })
  if(mission)rulesPanel(n)
 }
 function preview(){
  if(!check())return
  const modal=el(root,'dialog','','trial')
  const progress={inventory:[],completed:[]}
  const rules=doc.nodes.flatMap(n=>n.rules||[])
  const carried=new Set(rules.map(r=>r.need).filter(item=>item&&!rules.some(r=>r.give===item)))
  modal.onclose=()=>modal.remove()
  function play(r,notice=''){
   if(!r){progress.inventory=[];progress.completed=[]}
   modal.replaceChildren()
   const n=doc.nodes.find(n=>n.id===(r?.node||doc.start))
   if(r?.readyAt>Date.now()){
    el(modal,'small','PREVIEW · WAITING')
    countdown(modal,r.readyAt,()=>play(r))
    btn(modal,'Skip wait',()=>play({...r,readyAt:null}))
    btn(modal,'Close preview',()=>modal.close())
    return
   }
   el(modal,'small','PREVIEW · '+n.id)
   el(modal,'h2',n.speaker)
   el(modal,'p',r?.reply||n.text)
   if(progress.inventory.length)el(modal,'p','Inventory · '+progress.inventory.join(', '))
   if(!r||r.status==='active'){
    const entity=n.remote?{name:n.remote.label+' · '+n.remote.name}:destination(doc,n)
    if(notice)el(modal,'p',notice)
    if(r)for(const item of carried)if(!progress.inventory.includes(item)){
     btn(modal,'Simulate carrying '+item,()=>{progress.inventory.push(item);play(r)})
    }
    for(const rule of objectives(n)){
     btn(modal,(progress.completed.includes(rule.target)?'✓ ':'')+rule.label,()=>play(r,simulate(n,rule.target,progress)))
    }
    if(n.response)responseForm(modal,n,values=>play(advance(doc,r,previewChoice(n,values))))
    else for(const c of n.choices.filter(c=>available(c,r?.scores)))btn(modal,n.type==='exploration'?(entity?'Simulate reaching '+entity.name:'Simulate entering '+targetName(doc,n.target)):c.answer,()=>{
     const error=n.type==='exploration'&&simulate(n,n.target,progress)
     if(error)return play(r,error)
     play(advance(doc,r,c.id,n.target))
    })
   }else el(modal,'h3',r.status==='failed'?'Game over':'Module complete')
   if(r)el(modal,'p',attributes.map(k=>k+' '+r.scores[k]).join(' · '))
   btn(modal,'Try again',()=>play())
   btn(modal,'Close preview',()=>modal.close())
  }
  if(doc.startEvent&&doc.startEvent.kind!=='auto'){
   const event=doc.startEvent
   el(modal,'h2',starts[event.kind])
   el(modal,'p',event.hint||'Explore freely until the event occurs.')
   btn(modal,'Simulate trigger',()=>play())
   btn(modal,'Close preview',()=>modal.close())
  }else play()
  modal.showModal()
 }
 load(stories[0]);root.showModal()
}
