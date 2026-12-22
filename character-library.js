import {drawEntities,roles} from './map.js'

function identity(actor={}){
 const role=actor.role||'Employee'
 return {name:actor.name||'',role,department:actor.department||'',designation:actor.designation||'',
  gender:actor.gender||'Unspecified',uniform:actor.uniform||roles[role],hair:actor.hair||'#24323b',
  skin:actor.skin||'#ffc582',accessory:actor.accessory||'None'}
}
function conversation(actor={}){
 return {message:actor.message||'',topics:(actor.topics||[]).map(({question,reply})=>({question,reply}))}
}
function add(parent,tag,text=''){
 const e=document.createElement(tag);e.textContent=text;parent.append(e);return e
}
function portrait(parent,actor){
 const canvas=add(parent,'canvas')
 canvas.width=36;canvas.height=44
 const ctx=canvas.getContext('2d')
 const draw=()=>{
  ctx.clearRect(0,0,36,44)
  drawEntities(ctx,[{...actor,type:'npc',x:18,y:38}])
 }
 draw();return draw
}
export function characterLibrary(parent,rpc,{actor,place,link,updated,browseOnly}){
 const modal=add(parent,'dialog')
 modal.className='characterLibrary'
 const title=add(modal,'div');title.className='row'
 add(title,'h2','Character library')
 const close=add(title,'button','Close library')
 const content=add(modal,'div'),status=add(modal,'p','Loading characters…')
 status.setAttribute('role','status')
 let profiles=[],existing=[],working=false
 const button=(parent,text,fn)=>{
  const b=add(parent,'button',text)
  b.onclick=async()=>{
   if(working)return
   status.textContent=''
   try{await fn()}catch(error){status.textContent=error.message}
  }
  return b
 }
 async function request(action,payload={}){
  working=true;modal.inert=true
  try{
   const result=await rpc(action,payload)
   if(result.error)throw Error(result.error)
   return result
  }finally{working=false;modal.inert=false}
 }
 close.onclick=()=>modal.close()
 modal.oncancel=e=>{e.stopPropagation();if(working)e.preventDefault()}
 modal.onclose=()=>modal.remove()
 modal.showModal()
 async function load(initial=false){
  const data=await request('characters')
  profiles=data.profiles;existing=data.existing
  status.textContent=''
  if(initial&&actor&&!browseOnly){
   const saved=profiles.find(c=>c.id===actor.profileId)
   if(saved)return edit(saved)
   if(!actor.profileId)return edit({profile:actor,defaults:conversation(actor)},true)
  }
  browse()
 }
 function browse(){
  content.replaceChildren()
  const tools=add(content,'div');tools.className='row'
  const search=add(tools,'input')
  search.type='search';search.placeholder='Search name, role or department';search.setAttribute('aria-label','Find character')
  const tab=add(tools,'select')
  tab.setAttribute('aria-label','Character source')
  tab.add(new Option('Library ('+profiles.length+')','saved'))
  tab.add(new Option('Existing characters ('+existing.length+')','existing'))
  if(!profiles.length&&existing.length)tab.value='existing'
  button(tools,'+ New character',()=>edit({}))
  const body=add(content,'div');body.className='characterCards'
  function render(){
   body.replaceChildren()
   const old=tab.value==='existing'
   const records=old?existing.map(({actor,source})=>({profile:actor,source,defaults:conversation(actor)})):profiles
   for(const rec of records){
    const {profile:p,source,uses=[]}=rec
    if(![p.name,p.role,p.department,p.designation,source].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()))continue
    const card=add(body,'div')
    portrait(card,p);add(card,'h3',p.name)
    add(card,'small',[p.designation||p.role||'Employee',p.department].filter(Boolean).join(' · '))
    if(old){
     add(card,'p',source)
     add(card,'small','Creates a new profile. The original placement stays independent until linked.')
     button(card,'Create profile',()=>edit(rec))
     continue
    }
    const usage=add(card,'details')
    add(usage,'summary',uses.length+' saved sources')
    for(const source of uses)add(usage,'div',source)
    const actions=add(card,'div');actions.className='row'
    button(actions,'Add to map',()=>{place({profileId:rec.id,...p});modal.close()}).className='gold'
    if(rec.defaults.message||rec.defaults.topics?.length)
     button(actions,'Add with dialogue',()=>{place({profileId:rec.id,...p,...structuredClone(rec.defaults)});modal.close()})
    if(actor&&actor.profileId!==rec.id)button(actions,'Link selected',()=>{link(actor,rec);modal.close()})
    button(actions,'Edit',()=>edit(rec))
    button(actions,'Duplicate',()=>edit({profile:{...p,name:(p.name+' copy').slice(0,60)},defaults:rec.defaults}))
    button(actions,'Delete',async()=>{
     if(!confirm('Delete '+p.name+' from the library?'))return
     await request('delete_character',{id:rec.id,revision:rec.revision})
     await load()
    }).disabled=!!uses.length
   }
   if(!body.children.length)add(body,'p','No matching characters. Create a profile or select a character in Map editor and choose Save to library.')
  }
  tab.onchange=search.oninput=render;render()
 }
 function edit(rec,attach=false){
  content.replaceChildren()
  const p=identity(rec.profile)
  const defaults=conversation(rec.defaults)
  const preview=add(content,'div');preview.className='row'
  const draw=portrait(preview,p)
  add(preview,'p',attach?'Save a shared profile and link this placement. Apply the map to keep the link.':rec.id?'Saving updates identity and appearance in all linked modules and maps.':'Save a character, then choose Add to map.')
  const fields=add(content,'div');fields.className='profileFields'
  function field(key,title,options){
   const label=add(fields,'label',title)
   const input=add(label,Array.isArray(options)?'select':'input')
   if(Array.isArray(options))for(const value of options)input.add(new Option(value,value))
   else{input.type=options||'text';input.maxLength=60}
   input.value=p[key]
   input.oninput=()=>{
    if(key==='role'&&p.uniform===roles[p.role])uniform.value=p.uniform=roles[input.value]
    p[key]=input.value;draw()
   }
   return input
  }
  field('name','Character name')
  field('role','Role',Object.keys(roles))
  field('designation','Designation')
  field('department','Department')
  field('gender','Gender',['Unspecified','Female','Male','Other'])
  field('accessory','Accessory',['None','Glasses','Badge'])
  const uniform=field('uniform','Outfit color','color')
  field('skin','Skin tone','color');field('hair','Hair color','color')
  const box=add(content,'details')
  add(box,'summary','Optional default conversation')
  add(box,'small','Copied only when you choose Add with dialogue. Existing placements keep their own replies and scores.')
  const message=add(add(box,'label','Introduction'),'textarea')
  message.maxLength=500;message.value=defaults.message;message.oninput=()=>defaults.message=message.value
  const topics=add(box,'div')
  function choices(){
   topics.replaceChildren()
   defaults.topics.forEach((t,i)=>{
    for(const key of ['question','reply']){
     const field=add(add(topics,'label',(key==='question'?'Choice ':'Reply ')+(i+1)),'input')
     field.maxLength=key==='question'?120:500;field.value=t[key];field.oninput=()=>t[key]=field.value
    }
    button(topics,'Remove choice '+(i+1),()=>{defaults.topics.splice(i,1);choices()})
   })
   if(defaults.topics.length<8)button(topics,'+ Default choice',()=>{defaults.topics.push({question:'',reply:''});choices()})
  }
  choices()
  const actions=add(content,'div');actions.className='row'
  button(actions,'Back to library',browse)
  button(actions,attach?'Save and link':'Save profile',async()=>{
   p.name=p.name.trim()
   if(!p.name)throw Error('Enter a character name.')
   if(rec.id&&rec.uses?.length&&!confirm('Update this shared profile in '+rec.uses.length+' saved sources? Their local conversations and activities will stay unchanged.'))return
   const saved=await request('save_character',{id:rec.id,revision:rec.revision,profile:p,defaults})
   updated(saved)
   if(attach){link(actor,saved);modal.close()}
   else await load()
  }).className='gold'
 }
 load(true).catch(error=>status.textContent=error.message)
}
