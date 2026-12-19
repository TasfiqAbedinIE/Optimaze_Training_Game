const schedule=[
 [480,5,'Complete HR registration','Farhana · HR','Welcome to Evergreen Apparels Ltd.! Please fill out your joining form for Industrial Engineering. Your reporting manager is Arif. I’ll prepare your ID and tools while you register.'],
 [510,6,'Meet your mentor','Arif · IE Manager','Our last export order lost a day because the bundles went to the wrong section. Follow order EA-104 through the factory. It is a navy T-shirt with a printed front and an embroidered crest. Start with Karim.'],
 [540,4,'Trace the fabric','Karim · Store','See the shade number on this roll? We issue matching lots of navy knit to Cutting. Mixing lots can leave a shirt with two shades of blue. Write down where the rolls go.'],
 [585,0,'Meet Mina on the floor','Mina · Cutting','We spread the fabric, cut panels and ticket each bundle. These front panels need a print before the crest is stitched. Take this ticket to Printing after tea at 10:30.'],
 [645,2,'Check the print ticket','Lina · Printing','Tea break is over. Here is the first printed panel. We check the position against the approved sample before releasing the bundle to Embroidery.'],
 [705,3,'Follow the crest','Noor · Embroidery','The crest goes above the print on this order. Once we trim the loose threads, we send the panels for assembly. Meet Rafiq after lunch from 1 to 2.'],
 [840,1,'Confirm the handoff','Rafiq · Sewing','We match the decorated fronts with backs and sleeves by bundle number. A missing ticket can stop a whole line. Take your notes to Arif.'],
 [870,6,'Rebuild the order route','Arif · IE Manager',''],
 [1005,6,'Attend your review','Arif · IE Manager','']
]
function time(m){
 m=Math.floor(m)
 return (Math.floor(m/60)%12||12)+':'+String(m%60).padStart(2,'0')+(m>=720?' PM':' AM')
}
const $=s=>document.querySelector(s)
export function career({show,visit,refresh,places}){
 let key,state,practice=false
 const save=()=>localStorage.setItem(key,JSON.stringify(state))
 const current=()=>schedule[state.step]
 const active=()=>!practice&&!!current()
 const goal=()=>current()?.[1]??-1
 const screen=(tag,title,text,buttons)=>{
  show('<small>'+tag+'</small><h2>'+title+'</h2><div>'+text+'</div>'+buttons.map(([name])=>'<button>'+name+'</button>').join(''))
  $('#body').querySelectorAll('button').forEach((el,i)=>el.onclick=buttons[i][1])
 }
 function portrait(person){
  const color=['#aa4555','#34668f','#458368','#c66a30','#714795','#894650','#296b71'][schedule.findIndex(s=>s[3]===person)]
  return '<span class="face" aria-hidden="true" style="--shirt:'+color+'"></span>'
 }
 function intro(){
  show('<small>EVERGREEN APPARELS LTD. · GAZIPUR, BANGLADESH</small><h2>My first day</h2><p>Monday, 8:00 AM. You’ve just arrived at the factory gate for your first job in Bangladesh’s ready-made garment industry.</p><p>You have 30 training days to earn a permanent position. Your first message is from Farhana in HR.</p><form><label>Your name<input autofocus required maxlength="30" placeholder="Trainee name"></label><button>Read message</button></form><button id="practice">Practice mode</button>')
  $('#practice').onclick=toggle
  $('#body form').onsubmit=e=>{
   e.preventDefault()
   const name=$('#body input').value.trim()
   if(!name)return
   state.name=name;save()
   screen('INBOX · 8:00 AM','Farhana · HR',portrait('Farhana · HR')+'<p>Good morning, <span id="trainee"></span>! Please check in at HR by 8:15 AM. Look for the gold marker just north of the gate.</p>',[['Walk to HR',()=>visit(5)],['Explore on foot',close]])
   $('#trainee').textContent=name
  }
 }
 function close(){$('dialog').close()}
 function toggle(){
  practice=!practice
  close();refresh()
  if(!practice)journal()
 }
 function paint(){
  $('#clock').textContent=practice?'Practice':'Day 1/30 · '+time(state.minute)
  $('#journal').textContent=practice?'Career':current()?'Journal · '+places[goal()]:'Report'
 }
 function load(id){
  key='evergreen-day1-'+(id||'guest')
  state=JSON.parse(localStorage.getItem(key)||'null')||{name:'',minute:480,step:0,arrivals:[],errors:0}
  practice=false
  refresh()
  if(!state.name)intro()
  else journal()
 }
 function tick(ms){
  if(!active()||!state.name||document.hidden||$('dialog').open||state.minute>=1020)return
  const before=Math.floor(state.minute)
  state.minute=Math.min(state.step===0?1005:1020,state.minute+ms/2000)
  if(Math.floor(state.minute)!==before){paint();save()}
 }
 function journal(){
  if(practice)return toggle()
  if(!state.name)return intro()
  if(!current())return report()
  screen('TRAINING DAY 1 OF 30 · '+time(state.minute),'My first day',
   '<p id="badge"></p>'+schedule.map(([m,i,title],j)=>'<div class="agenda">'+(j<state.step?'✓':j===state.step?'▶':'·')+' '+time(m)+' · '+title+' ('+places[i]+')</div>').join('')+
   '<p>Tea 10:30 AM · Lunch 1 PM · Close 5 PM</p><p>Check in within 15 minutes of each start. Dialogues pause the clock. You can catch up if you run late.</p>',
   [['Visit '+places[goal()],()=>visit(goal())],['Practice mode',toggle]])
  $('#badge').textContent=state.name+' · Trainee IE · EA-104'
  if(state.goal)$('#badge').append(document.createElement('br'),state.course+' · Goal: '+state.goal)
 }
 function finish(arrival=state.minute){
  state.arrivals.push(Math.floor(arrival))
  state.step++
  if(!current())state.minute=1020
  save();refresh()
  if(!current())return report()
  const receipt=state.step===1?'<p>Registered at '+time(state.minute)+'. You received your employee ID, notebook, calculator and stopwatch.</p>':''
  screen('JOURNAL UPDATED · '+state.step+' / 9',current()[2],receipt+'<p>'+places[goal()]+' · '+time(current()[0])+'</p>',[['Visit '+places[goal()],()=>visit(goal())],['Walk myself',close]])
 }
 function report(){
  const late=state.arrivals.filter((m,i)=>m>schedule[i][0]+15).length
  screen('5:00 PM · DAY 1 OF 30','First shift complete',
   '<p id="badge"></p><p>Orientation complete · 5/5 departments visited<br>Order EA-104 routed correctly · '+(state.errors+1)+' attempts<br>On time · '+(9-late)+'/9 appointments<br>Career reward · 250 XP</p><p>Arif: “'+(late?'You traced the bundle correctly. Tomorrow, check the journal before each handoff.':'You caught every handoff on time. I can trust you with the next order.')+'”</p><p>Day 2 is still in development.</p>',
   [['Explore campus',close],['Practice mode',toggle]])
  $('#badge').textContent=state.name+' · Evergreen Apparels Ltd.'
 }
 function exercise(){
  const order=[4,0,2,3,1],chosen=[]
  function render(note=''){
   const options=[3,1,4,2,0].filter(i=>!chosen.includes(i)).map(i=>[places[i],()=>{chosen.push(i);render()}])
   if(chosen.length)options.push(['Undo',()=>{chosen.pop();render()}])
   if(chosen.length===5)options.push(['Submit route',()=>{
    const j=chosen.findIndex((v,i)=>v!==order[i])
    if(j<0)return finish()
    state.errors++;save();chosen.splice(j)
    render('Check step '+(j+1)+'. '+['Start with the fabric rolls.','Cut the panels before decorating them.','This order needs the print first.','Stitch the crest before assembly.','Join the panels last.'][j])
   }])
   screen('ARIF · ORDER EA-104','Rebuild the order route','<p>Select the departments in sequence for our navy T-shirt. The print goes on before the crest.</p><p>'+(chosen.map(i=>places[i]).join(' → ')||'Choose the first department.')+'</p><p>'+note+'</p>',options)
  }
  render()
 }
 function registration(){
  const arrival=state.minute
  show(`<small>EVERGREEN APPARELS LTD. · HR / 01</small>
   <h2>Trainee joining form</h2>
   <p>Day 1 · ${time(arrival)} – ${time(arrival+15)} · 15 game minutes</p>
   <form id="joining">
    <label>Name on employee ID<input name="badge" required maxlength="30"></label>
    <label>Academic background<select name="course" required>
     <option value="">Choose your background</option><option>Industrial engineering</option><option>Textile engineering</option><option>Apparel manufacturing</option><option>Other</option>
    </select></label>
    <label>Assigned department<select name="department" required>
     <option value="">Select department</option><option>Quality Assurance</option><option>Industrial Engineering</option><option>Production Planning</option>
    </select></label>
    <label>Reporting manager<select name="mentor" required>
     <option value="">Select manager</option><option>Farhana</option><option>Arif</option><option>Mina</option>
    </select></label>
    <label>What do you want to learn in 30 days?<input name="goal" required maxlength="100" placeholder="For example, how to balance a line"></label>
    <label><input type="checkbox" required> I’ve checked my details.</label>
    <div role="alert"></div>
    <button>Submit and collect ID</button>
   </form>`)
  const form=$('#joining')
  form.elements.badge.value=state.name
  form.onsubmit=e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(form))
   const error=form.querySelector('[role=alert]')
   if(!data.badge.trim()||!data.goal.trim())return error.textContent='Enter a name and a learning goal.'
   if(data.department!=='Industrial Engineering'||data.mentor!=='Arif')return error.textContent='Farhana: Check your assignment. You report to Arif in Industrial Engineering.'
   state.name=data.badge.trim()
   state.course=data.course
   state.goal=data.goal.trim()
   state.minute=arrival+15
   finish(arrival)
  }
 }
 function meet(i){
  if(!current())return report()
  if(!state.name)return intro()
  if(i!==goal())return journal()
  const [start,,title,person,line]=current()
  if(state.minute<start)return screen('EARLY ARRIVAL · '+time(state.minute),title,'<p>Your appointment starts at '+time(start)+'.</p>',[['Skip to '+time(start),()=>{state.minute=start;save();paint();meet(i)}],['Explore',close]])
  if(state.step===7)return exercise()
  if(state.step===8)return finish()
  screen(title.toUpperCase()+' · '+time(state.minute),person,portrait(person)+'<p>'+line+'</p>',[state.step?['Record in journal',()=>finish()]:['Open joining form',registration]])
 }
 window.addEventListener('pagehide',save)
 return {load,paint,tick,journal,meet,goal,active,isPractice:()=>practice,xp:()=>current()?0:250}
}
