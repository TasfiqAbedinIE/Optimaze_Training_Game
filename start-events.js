export const starts={auto:'Automatic',npc:'Character interaction',map:'Enter map',zone:'Enter zone',object:'Object interaction'}
export function candidates(doc,kind){
 const layout=doc.campus?.layout
 const list=(doc.entities||[]).filter(e=>e.type===kind&&!e.scope)
 if(kind==='npc')list.push(...(layout?.characters||[]))
 if(kind==='object')list.push(...(layout?.machines||[]).map(m=>({id:m.id,name:m.code})))
 return list
}
export function startIssue(doc){
 const event=doc.startEvent
 if(!event||event.kind==='auto')return
 if(event.kind==='map')return doc.campus?null:'Assign a published map for the map entry trigger.'
 if(!candidates(doc,event.kind).some(e=>e.id===event.target))return 'Choose a valid start target. Use Entire module visibility in Map editor.'
}
export function startPanel(root,doc,stories,apply){
 const modal=document.createElement('dialog')
 modal.className='trial startPanel'
 root.append(modal)
 const event={kind:'auto',target:'',after:'',hint:'',...doc.startEvent}
 modal.innerHTML=`<h2>Module start trigger</h2><p></p>
 <label>Start trigger<select id="eventKind"></select></label>
 <label>Prerequisite<select id="eventAfter"></select></label>
 <label>Trigger target<select id="eventTarget"></select></label>
 <label>Optional instruction<input maxlength="150" placeholder="Leave blank for free exploration"></label>
 <label id="replayLabel"><input type="checkbox"> Allow replay after completion</label>
 <p role="status"></p><button>Cancel</button><button class="publish">Apply trigger</button>`
 const $=s=>modal.querySelector(s),kind=$('#eventKind'),target=$('#eventTarget'),after=$('#eventAfter'),hint=$('input'),status=$('[role=status]')
 $('p').textContent=doc.code+' · '+(doc.campus?.layout.name||'Default campus')+' · '+doc.start
 for(const [key,title] of Object.entries(starts))kind.add(new Option(title,key))
 kind.value=event.kind
 after.add(new Option('Follow existing module links',''))
 for(const s of stories)if(s.code!==doc.code)after.add(new Option(s.code+' completed · '+s.title,s.code))
 after.value=event.after
 const repeat=$('#replayLabel input')
 repeat.checked=!!event.repeat
 hint.value=event.hint
 function update(){
  const k=kind.value,required=['npc','object','zone'].includes(k)
  target.parentElement.hidden=!required
  hint.parentElement.hidden=!required
  repeat.parentElement.hidden=!required
  after.parentElement.hidden=k==='auto'||doc.code==='D1M1'
  target.replaceChildren(new Option('Select target…',''))
  if(required)for(const e of candidates(doc,k))target.add(new Option(e.name,e.id))
  target.value=event.target
  status.textContent=required?'Choose a permanent character, equipment or an entire-module marker. Add missing markers in Map editor.':k==='map'?'The first node opens when you arrive on the assigned map.':'Use normal story progression.'
 }
 kind.onchange=update
 update()
 $('button').onclick=()=>modal.close()
 $('.publish').onclick=()=>{
  const startEvent={kind:kind.value,repeat:!repeat.parentElement.hidden&&repeat.checked,target:target.parentElement.hidden?'':target.value,after:after.parentElement.hidden?'':after.value,hint:hint.parentElement.hidden?'':hint.value.trim()}
  const issue=startIssue({...doc,startEvent})
  if(issue){status.textContent=issue;return}
  apply(startEvent);modal.close()
 }
 modal.onclose=()=>modal.remove()
 modal.showModal()
}
