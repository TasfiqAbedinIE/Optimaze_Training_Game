import {career} from './career.js'
import {room,walkable} from './cutting.js'
import {doors,draw,sites,clear,route} from './map.js'
const $=s=>document.querySelector(s),dialog=$('dialog'),body=$('#body')
const missions=[
 ['Cutting','Measure cycle time','Mina timed five identical cuts. Find the average seconds per piece.','28, 32, 29, 31 and 30 seconds','Add all five observations and divide by five.',30,'seconds','150 ÷ 5 = 30 seconds per piece.'],
 ['Sewing','Calculate SMV','Rafi needs the standard minute value for one seam.','Average time 40 seconds. Performance rating 90%. Add 15% of normal time as allowance.','Convert seconds to minutes, multiply by the rating, then multiply by 1.15.',0.69,'minutes','40 × 0.90 = 36 normal seconds. With allowance that becomes 41.4 seconds, or 0.69 minutes.'],
 ['Printing','Check labor productivity','Lina printed 480 good shirts with her team. Find good shirts per labor-hour.','6 operators each worked 8 hours.','Divide good output by total hours worked by all operators.',10,'shirts per labor-hour','480 ÷ (6 × 8) = 10 shirts per labor-hour.'],
 ['Embroidery','Balance the line','Help Noor meet a 40-second target at every station.','Station B can hand off independent 5-second tasks to A and C.','The slowest station sets the pace. Bring all three to 40 seconds.',null,'','All stations now take 40 seconds. Ideal output rises from 72 to 90 pieces per hour.'],
 ['Store','Check fabric stock','The store started with 320 meters of fabric. How many meters remain?','Received 80 meters and issued 145 meters to Cutting.','Add receipts and subtract issues.',255,'meters','320 + 80 - 145 = 255 meters remaining.']
]
let db,user,done=[],next,x=32,y=304,path=[],near=-1,keys=new Set(),busy=false
const places=[...missions.map(m=>m[0]),'HR','IE Office']
const story=career({show,visit,refresh,places})
$('#journal').onclick=story.journal
const labels=places.map((name,i)=>{
 let el=document.createElement('button')
 el.onclick=()=>visit(i);$('section').append(el);return el
})
const canvas=$('canvas')
const world=$('#world'),view=$('section'),enter=$('#enter')
labels.forEach((el,i)=>{
 const [x,y,w,h,side]=sites[i]
 world.append(el)
 el.style.left=(x+w/2)/6+'%'
 el.style.top=(y+(side==='south'?(h-32)/2:h*.16))/3.6+'%'
})
let inside=false,assigned=false
const stops=[[300,136],[166,186],[300,326]]
const signs=['Mina · Supervisor','Table 01','Exit'].map((name,i)=>{
 const el=document.createElement('button')
 el.textContent=name
 el.hidden=true
 el.style.left=stops[i][0]/6+'%'
 el.style.top=[65,76,347][i]/3.6+'%'
 el.onclick=()=>go(...stops[i])
 world.append(el)
 return el
})
function go(a,b){
 keys.clear()
 path=route(x,y,a,b,inside?walkable:clear)
 updateEntrance()
}
function switchRoom(value){
 inside=value
 keys.clear();path=[]
 ;[x,y]=inside?[300,280]:[158,238]
 labels.forEach(el=>el.hidden=inside)
 near=-1;enter.hidden=true
 canvas.setAttribute('aria-label',inside?'Cutting floor':'Garment factory campus')
 view.scrollLeft=x/600*world.clientWidth-view.clientWidth/2
 view.scrollTop=y/360*world.clientHeight-view.clientHeight/2
 updateEntrance()
}
function interact(){
 if(near<0)return
 if(!inside){
  if(near===0&&(story.isPractice()||story.goal()===0))return switchRoom(true)
  if(story.isPractice()&&near<5)return quest(near)
  return story.isPractice()?story.journal():story.meet(near)
 }
 if(near===2)return switchRoom(false)
 if(!story.isPractice()){
  if(near===0)return story.meet(0)
  return go(...stops[0])
 }
 if(near===0){
  show('<small>MINA · CUTTING SUPERVISOR</small><h2>Welcome to the cutting floor</h2><p>We need a cycle time for our next order. Go to Table 01 and record five cuts of the same pattern. Each cycle ends when one piece is ready.</p><p>Find the average seconds per piece. You can use the hint if you need it.</p><button>Go to Table 01</button>')
  $('#body button').onclick=()=>{assigned=true;dialog.close();go(...stops[1])}
 }else if(!assigned){
  show('<h2>Table 01</h2><p>Check in with Mina for your first assignment.</p><button>Find Mina</button>')
  $('#body button').onclick=()=>{dialog.close();go(...stops[0])}
 }else{
  const samples=[28,32,29,31,30]
  show('<small>TABLE 01 · TIME STUDY</small><h2>Cycle observations</h2><p>Read the saved stopwatch laps for five consecutive pieces.</p><ol></ol><button>Read lap 1</button>')
  const btn=$('#body button')
  let j=0
  btn.onclick=()=>{
   if(j===samples.length)return quest(0)
   $('#body ol').insertAdjacentHTML('beforeend','<li>'+samples[j++]+' seconds</li>')
   btn.textContent=j===samples.length?'Calculate average':'Read lap '+(j+1)
  }
 }
}
function updateEntrance(){
 if(inside){
  near=path.length?-1:stops.findIndex(([a,b])=>Math.abs(x-a)<=22&&Math.abs(y-b)<=18)
  signs.forEach((el,i)=>{
   el.hidden=i===near
   el.classList.toggle('active',i===(story.isPractice()&&assigned?1:0))
  })
  enter.hidden=near<0
  if(near>=0){
   enter.textContent=['Talk to Mina [E]',story.isPractice()?'Inspect Table 01 [E]':'Find Mina [E]','Leave Cutting [E]'][near]
   enter.style.left=signs[near].style.left
   enter.style.top=signs[near].style.top
  }
  return
 }
 signs.forEach(el=>el.hidden=true)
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
function refresh(){
 story.paint()
 next=!story.isPractice()?story.goal():missions.findIndex((_,i)=>!done.includes(i))
 labels.forEach((el,i)=>{el.classList.toggle('active',next===i);el.textContent=(story.isPractice()&&done.includes(i)?'✓ ':'')+places[i]})
 $('#xp').textContent=(done.length*100+story.xp())+' XP'
 $('#account').textContent=user?'Account ▾':'Guest ▾'
}
function show(html){
 keys.clear();path=[];body.innerHTML=html
 if(!dialog.open)dialog.showModal()
}
$('#close').onclick=()=>dialog.close()
function log(){
 if(!story.isPractice())return story.journal()
 show('<small>JUNIOR INDUSTRIAL ENGINEER</small><h2>Shift 01 · Quest log</h2>'+missions.map((m,i)=>'<button>'+ (done.includes(i)?'✓ ':'')+m[0]+' · '+m[1]+'</button>').join('')+'<p>'+(user?'Signed in':'Guest progress saves on this browser.')+'</p>')
 body.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>visit(i))
}
$('#help').onclick=()=>{
 show(`<h2>How to play</h2>
 <p>Follow the gold marker and open your journal for appointments. Two seconds of exploration advance the clock by one minute. Practice mode pauses your training day.</p>
 <p><em>Visit</em> Click or tap a building or its name to walk there automatically.</p>
 <p><em>Walk</em> Use WASD or the arrow keys. At a door, tap the entrance prompt or press E. Walk away to dismiss it. Tap any open field or road to move.</p>
 <p>Inside Cutting, select Mina or walk up to her and press E. In practice mode, follow her instructions at Table 01. Use the south exit to return outside.</p>
 <p>Check your answer to earn 100 XP per department. Open Hint if you get stuck. Press Esc or select × to close a dialogue.</p>
 <button>Quest log</button>`)
 $('#body button').onclick=log
}
function visit(i){
 dialog.close()
 if(inside&&i===0)return go(...stops[story.isPractice()&&assigned?1:0])
 if(inside)switchRoom(false)
 keys.clear()
 path=route(x,y,...doors[i])
 updateEntrance()
}
canvas.onclick=e=>{
 const rect=canvas.getBoundingClientRect()
 const a=(e.clientX-rect.left)*600/rect.width,b=(e.clientY-rect.top)*360/rect.height
 if(inside){
  if(Math.abs(a-300)<20&&Math.abs(b-97)<22)return go(...stops[0])
  if(a>=93&&a<=237&&b>=87&&b<=169)return go(...stops[1])
  if(b>333&&Math.abs(a-300)<40)return go(...stops[2])
  return go(a,b)
 }
 const i=sites.findIndex(([u,v,w,h])=>a>=u&&a<=u+w&&b>=v&&b<=v+h)
 if(i>=0)visit(i)
 else {path=route(x,y,a,b);updateEntrance()}
}
window.onkeydown=e=>{
 if(dialog.open)return
 const k=e.key.toLowerCase()
 if(k==='e'){
  if(e.repeat)return
  if(near>=0)interact()
  else log()
 }else if(['w','a','s','d','arrowleft','arrowright','arrowdown','arrowup'].includes(k)){
  e.preventDefault();path=[];keys.add(k)
 }
}
window.onkeyup=e=>keys.delete(e.key.toLowerCase())
window.onblur=()=>keys.clear()
let last=0,budget=0
function frame(t){
 story.tick(Math.min(500,t-last))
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
  updateEntrance()
  view.scrollLeft=x/600*world.clientWidth-view.clientWidth/2
  view.scrollTop=y/360*world.clientHeight-view.clientHeight/2
 }
 draw(x,y,inside||near===next?-1:next,t,moving,inside?room:null);requestAnimationFrame(frame)
}
function quest(i){
 let [name,title,prompt,data,hint,answer,unit,solution]=missions[i],loads=[35,50,35]
 show('<small>'+name.toUpperCase()+' / 100 XP</small><h2>'+title+'</h2><p>'+prompt+'</p><p>'+data+'</p><form>'+
 (answer?'<label>Answer in '+unit+'<input required type="number" min="0" step="any" autofocus></label>':'<div id="bars"></div>')+
 '<details><summary>Hint</summary>'+hint+'</details><button>Check answer</button><p role="status"></p></form>')
 function bars(){
 $('#bars').innerHTML=loads.map((n,j)=>'<div>'+'ABC'[j]+'<meter value="'+n+'" max="55"></meter>'+n+' s</div>').join('')+'<button type="button">B → A</button><button type="button">B → C</button><button type="button">Reset</button>'
 $('#bars').querySelectorAll('button').forEach((btn,j)=>btn.onclick=()=>{
 if(j===2)loads=[35,50,35]
 else if(loads[1]>40){loads[1]-=5;loads[j*2]+=5}
 bars()
 })
 }
 if(!answer)bars()
 $('form').onsubmit=e=>{
 e.preventDefault()
 if(answer?Math.abs($('input').valueAsNumber-answer)>0.00001:Math.max(...loads)>40){
 $('[role=status]').textContent=answer?'Try again. Check the units and open the hint.':'A station still exceeds 40 seconds. Reset to try another split.';return
 }
 let fresh=!done.includes(i)
 if(fresh){done.push(i);save(i);refresh()}
 show('<small>'+(fresh?'+100 XP':'REVIEW')+'</small><h2>'+(next<0?'Shift complete!':'Good work!')+'</h2><p>'+solution+'</p><button>'+(next<0?'Review shift':'Visit '+missions[next][0])+'</button>')
 $('#body button').onclick=()=>next<0?log():visit(next)
 }
}
function guest(){user=null;done=JSON.parse(localStorage.getItem('shift01')||'[]');story.load()}
function save(i){
 if(!user)localStorage.setItem('shift01',JSON.stringify(done))
 else db.from('shift_one').upsert({player:user.id,mission:i}).then(({error})=>{if(error)alert('Cloud save failed. Replay this station after signing in again.')})
}
async function loadUser(u){
 const {data,error}=await db.from('shift_one').select('mission').eq('player',u.id)
 if(error)throw error
 user=u;done=data.map(row=>row.mission);story.load(u.id)
}
$('#account').onclick=()=>{
 if(!db)return show('<h2>Guest engineer</h2>Progress saves in this browser. Accounts become available when the factory connects to Supabase.')
 if(user){
 show('<h2>Account</h2><p></p><button>Sign out</button>')
 $('#body p').textContent=user.email
 $('#body button').onclick=async()=>{const {error}=await db.auth.signOut();if(error)return alert(error.message);guest()}
 return
 }
 show('<h2>Engineer account</h2>Guest and account saves are separate.<form><input type="email" required placeholder="Email"><input type="password" minlength="6" required placeholder="Password"><button>Sign in</button><button value="new">Create account</button><p></p></form>')
 $('form').onsubmit=async e=>{
 e.preventDefault();if(busy)return;busy=true
 const form=e.target
 try{
 const {data,error}=await db.auth[e.submitter?.value==='new'?'signUp':'signInWithPassword']({email:form.elements[0].value,password:form.elements[1].value})
 if(error)throw error
 if(data.session){await loadUser(data.user)}
 else form.querySelector('p').textContent='Check your email to confirm your account.'
 }catch(err){form.querySelector('p').textContent=err.message}finally{busy=false}
 }
}
guest();requestAnimationFrame(frame)
const id=import.meta.env.VITE_SUPABASE_PROJECT_ID,key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
if(id&&key?.startsWith('sb_publishable_')){
 try{
 const {createClient}=await import('@supabase/supabase-js')
 db=createClient('https://'+id+'.supabase.co',key)
 const {data}=await db.auth.getSession()
 if(data.session)await loadUser(data.session.user)
 }catch(err){alert('Could not restore account. '+err.message)}
}
