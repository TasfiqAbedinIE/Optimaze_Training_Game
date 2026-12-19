import {places,advance,available,attributes,blankScores,countdown,gameDuration} from './story.js'
import './editor.css'

const kinds=['question','dialogue','condition','complete','game_over','exploration']
const newChoice=(i=1)=>({id:'a'+i,answer:'',next:'',effects:blankScores(),conditions:{},delaySeconds:0})
const newNode=id=>({id,type:'question',speaker:'Guard',text:'',nextModule:'',choices:[newChoice(),newChoice(2)]})
function validate(d){
 if(!/^D[1-9]\d*M[1-9]\d*$/.test(d.code))return 'Use a module code like D1M2.'
 if(!d.title.trim()||!d.location.trim())return 'Enter a module title and location.'
 const seen=new Set(),stack=new Set()
 function visit(id){
  if(stack.has(id))throw Error('Loop at '+id+'. Connect this path to an ending.')
  if(seen.has(id))return
  const n=d.nodes.find(n=>n.id===id)
  if(!n)throw Error('Choose a target for each connection.')
  if(n.type==='exploration'&&(!places.includes(n.target)||!n.speaker.trim()))throw Error('Choose a building and mission title for '+id+'.')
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
 try{visit(d.start)}catch(e){return e.message}
 const orphan=d.nodes.find(n=>!seen.has(n.id))
 if(orphan)return 'Connect or remove unused node '+orphan.id+'.'
}
export function openEditor(stories,publish,exit){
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
 btn(bar,'Preview',preview)
 btn(bar,'Publish',async()=>{
  if(!check()||writing||!confirm('Publish '+doc.code+' to the live game?'))return
  writing=true;root.inert=true;message.textContent='Publishing…'
  try{
   stories=await publish(doc)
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
 function render(){
  meta.replaceChildren()
  field(meta,'Module',doc.code,v=>doc.code=v.trim().toUpperCase()).disabled=!!doc.revision
  field(meta,'Title',doc.title,v=>doc.title=v)
  field(meta,'Location',doc.location,v=>doc.location=v)
  field(meta,'Start node',doc.start,v=>doc.start=v,doc.nodes.filter(n=>['question','dialogue'].includes(n.type)).map(n=>n.id))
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
   el(b,'small',(n.id===doc.start?'START · ':'')+n.id+' / '+n.type)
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
  field(pair,'Type',n.type,v=>{
   n.type=v;n.nextModule=''
   delete n.target
   if(v==='exploration'){
    n.target='HR';n.speaker='Find HR Building'
    n.choices=[{...newChoice(),answer:'Enter HR',next:n.choices[0]?.next||''}]
   }else if(['complete','game_over'].includes(v))n.choices=[]
   else if(v==='dialogue')n.choices=[{...newChoice(),answer:'Continue',next:n.choices[0]?.next||''}]
   else while(n.choices.length<2)n.choices.push(newChoice(n.choices.length+1))
   render()
  },n.id===doc.start?kinds.slice(0,2):kinds)
  const mission=n.type==='exploration'
  if(mission){
   field(side,'Enter building',n.target,v=>{
    if(n.speaker==='Find '+n.target+' Building')n.speaker='Find '+v+' Building'
    n.target=v;n.choices[0].answer='Enter '+v;inspect()
   },places)
   el(side,'p','Walk to the entrance and press E. Other buildings stay accessible.')
  }
  field(pair,mission?'Mission title':'Speaker',n.speaker,v=>n.speaker=v)
  field(side,mission?'Mission instructions':n.type==='condition'?'Internal routing note':'Dialogue',n.text,v=>n.text=v,null,'textarea')
  if(n.type==='complete')field(side,'Offer next module',n.nextModule,v=>n.nextModule=v,[['','End here'],...stories.filter(s=>s.code!==doc.code).map(s=>s.code)])
  if(n.type==='condition')el(side,'p','First matching route wins. Leave the final route unconditional.')
  n.choices.forEach((c,i)=>{
   const block=div(side,'option'),head=div(block,'row')
   el(head,'b',(n.type==='condition'?'Route ':'Choice ')+(i+1))
   if(n.choices.length>2)btn(head,'Remove',()=>{n.choices.splice(i,1);dirty=true;render()})
   if(!mission)field(block,n.type==='condition'?'Route label':'Answer',c.answer,v=>c.answer=v)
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
     const input=field(box,k,obj[k]??'',v=>{
      if(optional&&!v)delete obj[k]
      else obj[k]=Math.max(-9999,Math.min(9999,Math.trunc(Number(v))))
     },null,'number')
     input.placeholder='Any'
     input.onchange=()=>input.value=obj[k]??''
    }
   }
   el(block,'h4','Score changes')
   numbers(block,c.effects,false)
   if(!mission&&n.type!=='dialogue'){
    const details=el(block,'details')
    details.open=!!Object.keys(c.conditions).length
    el(details,'summary','Minimum scores to unlock')
    numbers(details,c.conditions,true)
   }
  })
  if(['question','condition'].includes(n.type))btn(side,'+ Choice',()=>{
   let i=1
   while(n.choices.some(c=>c.id==='a'+i))i++
   n.choices.push(newChoice(i));dirty=true;render();side.scrollTop=side.scrollHeight
  })
 }
 function preview(){
  if(!check())return
  const modal=el(root,'dialog','','trial')
  modal.onclose=()=>modal.remove()
  function play(r){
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
   if(!r||r.status==='active'){
    for(const c of n.choices.filter(c=>available(c,r?.scores)))btn(modal,n.type==='exploration'?'Simulate entering '+n.target:c.answer,()=>play(advance(doc,r,c.id,n.target)))
   }else el(modal,'h3',r.status==='failed'?'Game over':'Module complete')
   if(r)el(modal,'p',attributes.map(k=>k+' '+r.scores[k]).join(' · '))
   btn(modal,'Try again',()=>play())
   btn(modal,'Close preview',()=>modal.close())
  }
  play();modal.showModal()
 }
 load(stories[0]);root.showModal()
}

