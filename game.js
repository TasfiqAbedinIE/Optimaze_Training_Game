import {room,walkable} from './cutting.js'
import {doors,draw,sites,clear,route} from './map.js'
const $=s=>document.querySelector(s),dialog=$('dialog'),body=$('#body')
import fallback from './gate.json'
import hr from './hr.json'
import {places,advance,available,countdown,gameClock} from './story.js'
import {openEditor} from './editor.js'
let task=fallback
import {toolbox} from "./tools.js"
let user,x=32,y=304,path=[],near=-1,keys=new Set(),busy=false,inside=false
const labels=places.map((name,i)=>{
 let el=document.createElement('button')
 el.textContent=name;el.onclick=()=>{if(!mission())visit(i)};$('section').append(el);return el
})
const canvas=$('canvas')
const world=$('#world'),view=$('section'),enter=$('#enter')
labels.forEach((el,i)=>{
 const [x,y,w,h,side]=sites[i]
 world.append(el)
 el.style.left=(x+w/2)/6+'%'
 el.style.top=(y+(side==='south'?(h-32)/2:h*.16))/3.6+'%'
})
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
  animation=arrival(scene.querySelector('canvas'))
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
 path=route(x,y,a,b,inside?walkable:clear)
 updateEntrance()
}
function switchRoom(value,gate=false,point){
 inside=value
 keys.clear();path=[]
 ;[x,y]=point??(inside?[300,280]:gate?[32,304]:[158,238])
 labels.forEach(el=>el.hidden=inside)
 near=-1;enter.hidden=true
 canvas.setAttribute('aria-label',inside?'Cutting floor':'Garment factory campus')
 view.scrollLeft=x/600*world.clientWidth-view.clientWidth/2
 view.scrollTop=y/360*world.clientHeight-view.clientHeight/2
 updateEntrance()
 rememberPosition()
}
function interact(){
 if(near<0||busy)return
 const q=mission()
 if(!inside&&q&&places[near]===q.target){
  const building=places[near]
  keys.clear();path=[]
  return run(async()=>{
   await change('enter',{module:task.code,node:q.id,revision:task.revision,building,choice:q.choices[0].id})
   presentOutcome()
  })
 }
 if(!inside){
 if(near===0)return switchRoom(true)
 show("<h2>"+places[near]+"</h2><p>No tasks assigned.</p>")
 }else switchRoom(false)
}
function updateEntrance(){
 if(inside){
  near=!path.length&&Math.abs(x-300)<24&&y>=308?0:-1
  enter.hidden=near<0
  enter.textContent="Exit Cutting [E]"
  enter.style.left="50%"
  enter.style.top="80%"
  return
 }
 const i=path.length?-1:doors.findIndex(([a,b])=>Math.abs(x-a)<=12&&Math.abs(y-b)<=12)
 if(i===near)return
 near=i
 enter.hidden=i<0
 if(i<0)return
 enter.textContent='Enter '+places[i]+' [E]'
 enter.style.left=doors[i][0]/6+'%'
 enter.style.top=(doors[i][1]-34)/3.6+'%'
}
enter.onclick=interact
function show(html){
 leaveScene()
 keys.clear();path=[];dialog.classList.remove("locked");body.innerHTML=html
 if(!dialog.open)dialog.showModal()
}
$('#close').onclick=()=>{
 if(!busy)$('#auth')?guest():dialog.close()
}
dialog.oncancel=e=>{
 if(dialog.classList.contains("locked"))return e.preventDefault();if(busy||$('#auth')){
  e.preventDefault()
  if(!busy)guest()
 }
}
$("#help").onclick=()=>show("<h2>How to play</h2><p>Walk with WASD or arrow keys. Click-to-walk is available outside missions. Press E at a door. Leave Cutting through the south exit.</p><p>Review your scores in Behavior. Any negative score ends the game.</p>")
function visit(i){
 dialog.close()
 if(inside)switchRoom(false)
 keys.clear()
 path=route(x,y,...doors[i])
 updateEntrance()
}
canvas.onclick=e=>{
 if(mission())return
 const rect=canvas.getBoundingClientRect()
 const a=(e.clientX-rect.left)*600/rect.width,b=(e.clientY-rect.top)*360/rect.height
 if(inside){
 if(b>333&&Math.abs(a-300)<40)return go(300,326)
  return go(a,b)
 }
 const i=sites.findIndex(([u,v,w,h])=>a>=u&&a<=u+w&&b>=v&&b<=v+h)
 if(i>=0)visit(i)
 else {path=route(x,y,a,b);updateEntrance()}
}
window.onkeydown=e=>{
 if(dialog.open||busy||(!passed()&&!mission()))return
 const k=e.key.toLowerCase()
 if(k==='e'){
  if(e.repeat)return
  if(near>=0)interact()
  else if(passed())report(true)
 }else if(['w','a','s','d','arrowleft','arrowright','arrowdown','arrowup'].includes(k)){
  e.preventDefault();path=[];keys.add(k)
 }
}
window.onkeyup=e=>keys.delete(e.key.toLowerCase())
window.onblur=()=>keys.clear()
let last=0,budget=0
function frame(t){
 if(animation){
  if(animation.render(t)&&chat.hidden){
   chat.hidden=false
   $("#skip").hidden=true
  }
  last=t
  return requestAnimationFrame(frame)
 }
 budget+=Math.min(12,(t-last)*.2)
 last=t
 const ox=x,oy=y
 const held=(a,b)=>keys.has(a)||keys.has(b)
 while(budget>=2){
  budget-=2
  if(path.length){[x,y]=path.pop();continue}
  const dx=2*(held('d','arrowright')-held('a','arrowleft'))
  const dy=2*(held('s','arrowdown')-held('w','arrowup'))
  const free=inside?walkable:clear
  if(free(x+dx,y))x+=dx
  if(free(x,y+dy))y+=dy
 }
 const moving=x!==ox||y!==oy
 if(moving){
  rememberPosition()
  updateEntrance()
  view.scrollLeft=x/600*world.clientWidth-view.clientWidth/2
  view.scrollTop=y/360*world.clientHeight-view.clientHeight/2
 }
 draw(x,y,-1,t,moving,inside?room:null);requestAnimationFrame(frame)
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
  if(user){user=null;accountScreen()}
 }
 if(data.error)throw new Error(data.error)
 return data
}
$('#account').onclick=()=>{
 if(busy)return
 if(!configured){
  show('<h2>Guest engineer</h2><p>Progress saves in this browser.</p><button>Reset</button>')
  $('#body button').onclick=resetMenu
  return
 }
 if(user){
  show('<h2>Account</h2><p></p><button>Sign out</button><button id="reset">Reset</button>')
  $('#reset').onclick=resetMenu
  editorButton()
  $('#body p').textContent=user.username+' · '+user.email
  $('#body button').onclick=async()=>{
   if(busy)return
   busy=true
   try{
    await account('logout',{ticket:user.token})
   }catch{alert('Signed out locally. The server session could not be revoked and will expire within 24 hours.')}
   finally{busy=false;sessionStorage.removeItem(sessionKey);guest()}
  }
  return
 }
 accountScreen()
}
function accountScreen(){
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
  <button type="button" id="guest">Continue as guest</button>
  <span>Guest progress stays separate on this device.</span>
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
 $('#guest').onclick=guest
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
const guestKey='optimizar-D1M1'
let state={}
const waiting=()=>state.outcome?.readyAt>Date.now()
const passed=()=>!waiting()&&state.outcome&&(state.outcome.status?state.outcome.status==='passed':!Object.values(state.outcome.scores).some(v=>v<0))
async function storyRPC(action,payload={},ticket=user?.token){
 const data=await account(undefined,{action,payload,ticket},'game_story')
 if(data.serverNow){
  data.runId=data.startedAt
  const offset=Date.now()-data.serverNow
  if(data.startedAt)data.startedAt+=offset
  if(data.outcome?.readyAt)data.outcome.readyAt+=offset
 }
 return data
}
async function published(code){
 if(configured){
  try{
   const doc=await storyRPC('play',{code},null)
   if(doc)return doc
  }catch(e){if(!['D1M1','D1M2'].includes(code))throw e}
 }
 if(code==='D1M2')return hr
 if(code!=='D1M1')throw Error('Module unavailable.')
 return fallback
}
function editorButton(){
 if(!user||!state.editor)return
 button('Story editor',()=>run(async()=>{
  const {stories}=await storyRPC('editor')
  openEditor(stories,async doc=>(await storyRPC('publish',doc)).stories,()=>run(async()=>{await change("load");start()}))
 }))
}
const tools=toolbox(show,()=>state.notes,memo=>change('notes',{memo}))
async function change(action,fields={}){
 if(user){
  state=await storyRPC(action,fields)
  task=state.story
 }else{
  const saved=JSON.parse(localStorage.getItem(guestKey)||'{"notes":""}')
  if(action==='reset')saved.outcome=null
  if(action==='reset'||action==='load')task=await published(saved.outcome?.module||'D1M1')
  if(!saved.startedAt||action==='reset')saved.startedAt=Date.now()
  if(action==='answer'||action==='enter'){
   if(saved.outcome&&(saved.outcome.node!==fields.node||saved.outcome.module!==task.code||saved.outcome.revision!==task.revision||saved.outcome.status!=='active'||saved.outcome.readyAt>Date.now()))throw Error('Progress changed. Please reload.')
   saved.outcome=advance(task,saved.outcome,fields.choice,fields.building)
  }
  if(action==='continue'){
   if(saved.outcome?.status!=='passed'||!saved.outcome.nextModule)throw Error('Module locked.')
   task=await published(saved.outcome.nextModule)
   saved.outcome=advance(task,saved.outcome)
  }
  if(action==='notes')saved.notes=fields.memo
  localStorage.setItem(guestKey,JSON.stringify(saved))
  state=saved
 }
}
const clock=$('#clock')
function updateClock(){
 const value=gameClock(state.startedAt?Date.now()-state.startedAt:0)
 if(clock.textContent!==value)clock.textContent=value
}
setInterval(updateClock,250)
function mission(){
 const r=state.outcome
 if(r?.status==='active'&&!waiting()&&r.revision===task.revision)
  return task.nodes.find(n=>n.id===r.node&&n.type==='exploration')
}
// Keep walking coordinates local to this account and playthrough.
let positionKey,positionTimer
window.addEventListener('pagehide',()=>{
 if(positionKey)localStorage.setItem(positionKey,JSON.stringify({x,y,inside}))
})
function rememberPosition(){
 if(!positionKey)return
 clearTimeout(positionTimer)
 const key=positionKey,value=JSON.stringify({x,y,inside})
 positionTimer=setTimeout(()=>localStorage.setItem(key,value),150)
}
function paint(){
 const q=mission()
 $('#mission').hidden=!q
 labels.forEach(el=>el.disabled=!!q)
 if(q){
  $('#mission small').textContent=task.code+' / ACTIVE MISSION'
  $('#mission h2').textContent=q.speaker
  $('#mission p').textContent=q.text
 }
 $('#account').textContent=(user?.username||'Guest')+' ▾'
 updateClock()
 tools.disabled=!passed()
 $('#journal').hidden=!passed()
 $('main').inert=!passed()&&!q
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
function lock(){
 dialog.classList.add('locked')
 editorButton()
 if(configured)button(user?'Sign out':'Log in',()=>run(async()=>{
  if(user){
   await account('logout',{ticket:user.token})
   sessionStorage.removeItem(sessionKey)
   user=null
  }
  accountScreen()
 }))
}
function presentOutcome(){
 if(waiting()||state.outcome.status==='active')gate()
 else report()
}
function gate(){
 if(mission()){
  leaveScene();dialog.close();dialog.classList.remove('locked')
  paint();updateEntrance()
  return
 }
 const inline=task.code==='D1M1'
 paint()
 if(inline)conversation()
 else show('<small></small><h2></h2><p></p>')
 const r=state.outcome
 const q=task.nodes.find(n=>n.id===(r?.node||task.start))
 $('#body small').textContent=inline?'DAY 1 / MODULE 1  ·  '+task.location:task.code+' · '+task.title
 if(!q||r&&r.revision!==task.revision){
  $('#body p').textContent='The story changed. Restart to load the new version.'
  const reset=button('Restart D1M1',restart)
  if(inline)body.querySelector('.answers').append(reset)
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
 q.choices.filter(c=>available(c,r?.scores)).forEach(c=>{
  const option=button(c.answer,()=>run(async()=>{
   await change('answer',{module:task.code,node:q.id,choice:c.id,revision:task.revision})
   if(inline)previous=c.answer
   presentOutcome()
  }))
  if(inline)body.querySelector('.answers').append(option)
 })
 lock()
}
function report(status=false){
 paint()
 const ok=passed()
 const inline=!status&&task.code==="D1M1"&&!scene.hidden
 if(inline){
  conversation()
  body.querySelector('article h2').textContent=state.outcome.speaker||'Guard'
  body.querySelector('article p').textContent=state.outcome.reply
  body.querySelector('.answers').innerHTML='<h2>'+(ok?'Module complete':'Game over · You’re fired')+'</h2>'
 }else show('<small>D1M1 · BEHAVIOR</small><h2>'+(ok?'Module complete':'Game over · You’re fired')+'</h2><p></p><dl></dl>')
 $('#body small').textContent=status?'BEHAVIOR':task.code+' · '+task.location
 if(!inline)$('#body p').textContent=(state.outcome.speaker||'Guard')+' — '+state.outcome.reply
 if(ok&&state.outcome.nextModule)button('Continue to '+state.outcome.nextModule,()=>run(async()=>{
  await change('continue')
  gate()
 }))
 if(status)for(const [name,value] of Object.entries(state.outcome.scores)){
  const row=document.createElement('div')
  row.textContent=name+'  '+(value>0?'+':'')+value
  if(value<0)row.style.color='#ad3021'
  $('#body dl').append(row)
 }
 button(ok?'Explore campus':'Restart D1M1',ok?()=>{leaveScene();dialog.close()}:restart)
 if(inline)body.querySelector('.answers').append(...body.querySelectorAll('footer button'))
 if(!ok)lock();else button('Restart D1M1',resetMenu)
}
function restart(){return run(async()=>{await change('reset');start()})}
function resetMenu(){
 show('<h2>Restart D1M1?</h2><p>All modules and scores will restart. Your notes will be kept.</p>')
 button('Restart',restart)
}
function start(){
 leaveScene()
 tools.reset()
 positionKey='optimizar-position-'+(user?.email||'guest')+'-'+(state.runId||state.startedAt)
 const p=JSON.parse(localStorage.getItem(positionKey)||'null')
 if(p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&(p.inside?walkable:clear)(p.x,p.y))
  switchRoom(!!p.inside,false,[p.x,p.y])
 else switchRoom(false,true,doors[places.indexOf(state.checkpoint)])
 paint()
 if(!state.outcome||waiting()||state.outcome.status==='active')gate()
 else if(!passed())report()
 else dialog.close()
}
async function guest(){user=null;await change('load');start()}
async function loadUser(data){
 const saved=await storyRPC('load',{},data.token)
 task=saved.story
 sessionStorage.setItem(sessionKey,data.token)
 user=data
 state=saved
 start()
}
$('#journal').onclick=()=>report(true)
paint()
requestAnimationFrame(frame)
$('header').inert=true
if(configured){
 const ticket=sessionStorage.getItem(sessionKey)
 if(ticket){
  try{await loadUser({...await account('restore',{ticket}),token:ticket})}
  catch(err){accountScreen();$('#auth [role=status]').textContent=err.message}
 }else accountScreen()
}else await guest()
$('header').inert=false
