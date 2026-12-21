import {readFileSync} from 'node:fs'
import {gameClock,advance} from './story.js'
import {simulate} from './interactions.js'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {preview} from 'vite'
assert.equal(gameClock(0),'Day 1 · 8:00 AM')
assert.equal(gameClock(5000),'Day 1 · 8:01 AM')
assert.equal(gameClock(300000),'Day 1 · 9:00 AM')
assert.equal(gameClock(16*60*5000),'Day 2 · 12:00 AM')
const server=await preview({preview:{host:'127.0.0.1',port:4199,strictPort:true}})
const browser=await chromium.launch({channel:'chrome'})
try{
for(const url of ['http://127.0.0.1:4199/',new URL('Play.html',import.meta.url).href]){
console.log(url)
const p=await browser.newPage({viewport:{width:1280,height:800}})
p.setDefaultTimeout(6000)
p.on('pageerror',console.error)
const click=s=>p.getByRole('button',{name:s,exact:true}).click()
 const gate=JSON.parse(readFileSync('gate.json')),hr=JSON.parse(readFileSync('hr.json'))
 let played=[]
 let saved={story:gate,startedAt:Date.now(),notes:''}
 await p.route('**/rpc/game_account',route=>route.fulfill({json:{token:'mock',username:'Test',email:'player@example.invalid'}}))
 await p.route('**/rpc/game_story',route=>{
  const {action,payload}=route.request().postDataJSON()
  if(action==='play')return route.fulfill({json:payload.code===hr.code?hr:gate})
  if(action==='history')return route.fulfill({json:{played}})
  if(action==='reset')played=[]
  if(action==='interact'||action==='enter'&&saved.inventory){
   const node=saved.story.nodes.find(n=>n.id===saved.outcome.node)
   assert.equal(simulate(node,payload.building,saved),'')
  }
  if(action==='answer'||action==='enter')saved.outcome=advance(saved.story,saved.outcome,payload.choice,payload.building)
  if(action==='continue'){
   saved.story=hr
   saved.outcome=advance(hr,saved.outcome)
  }
  if(action==='notes')saved.notes=payload.memo
  if(action==='reset')saved={story:gate,startedAt:Date.now(),notes:saved.notes}
  const {code,title}=saved.story
  if(!played.some(m=>m.code===code))played.push({code,title,topics:[]})
  if(action==='topic')played.at(-1).topics.push(payload.question)
  return route.fulfill({json:saved})
 })
 await p.clock.install()
 await p.goto(url)
 await p.fill('[name=mail]','player@example.invalid')
 await p.fill('[name=pw]','test1234')
 await p.click('#auth [type=submit]')
 await p.click('#skip')
 await p.waitForSelector('#chat article')
 assert.equal(await p.isVisible('#clock'),true)
 assert.equal(await p.textContent('#clock'),'Day 1 · 8:00 AM')
 assert.equal(await p.isVisible('#journal'),false)
 assert.equal(await p.locator('#chat .runningScores, #chat dl, dialog[open]').count(),0)
 assert.equal(await p.isDisabled('#tools button'),true)
 await click('Module')
 await p.waitForSelector('#playerPanel summary')
 assert.equal(await p.locator('#playerPanel summary').count(),1)
 assert.equal(await p.locator('#playerPanel').innerText().then(t=>t.includes(hr.title)),false)
 await p.keyboard.press('Escape')
 await click('Attributes')
 assert.deepEqual(await p.locator('meter').evaluateAll(bars=>bars.map(b=>b.value)),Array(7).fill(0))
 await p.keyboard.press('Escape')
 await p.locator('#body button').nth(2).click()
 await p.getByText(/Game over/).waitFor()
 await p.keyboard.press('Escape')
 await click('Account settings')
 await p.click('#reset')
 await click('Restart')
 await p.click('#skip')
 await p.locator('#body button').nth(1).click()
 await p.getByText(/Do you have your appointment letter/).waitFor()
 await p.reload()
 await p.getByText(/Do you have your appointment letter/).waitFor()
 assert.equal(await p.isDisabled('#tools button'),true)
 await p.locator('#body button').first().click()
 await p.waitForSelector('.storyTimer')
 assert.equal(await p.isVisible('text=Explore campus'),false)
 assert.equal(await p.isDisabled('#tools button'),true)
 const due=saved.outcome.readyAt
 assert.ok(await p.evaluate(d=>d-Date.now()>23000,due))
 await p.reload()
 await p.waitForSelector('.storyTimer')
 assert.equal(saved.outcome.readyAt,due)
 await p.clock.fastForward(24000)
 await p.waitForSelector('#mission',{timeout:6000})
 assert.ok(await p.evaluate(d=>Date.now()>=d,due))
 await p.waitForFunction(()=>document.querySelector('#clock').textContent==='Day 1 · 8:05 AM')
 assert.equal(await p.locator('#chat dl').count(),0)
 assert.equal(await p.textContent('#mission h2'),'Find HR Building')
 const hrLabel=p.getByRole('button',{name:'HR',exact:true})
 assert.equal(await hrLabel.isVisible(),false)
 await p.keyboard.press('e')
 await p.getByText(/red roof/).waitFor()
 await click('Back to campus')
 assert.equal(await hrLabel.isVisible(),false)
 await p.reload()
 await p.waitForSelector('#mission')
 // Step the character with a deterministic animation clock.
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+1500)))
 async function walk(key,ms){
  await p.keyboard.down(key)
  await p.clock.runFor(ms)
  await p.keyboard.up(key)
 }
 // Keep clear of the adjacent entrance even with one extra animation frame.
 await walk('d',720)
 await p.keyboard.press('e')
 await p.getByText('Gate junction').waitFor()
 await p.keyboard.press('Escape')
 // Follow the road north to Sewing's wall, then turn west toward HR.
 // This avoids the narrow gap between Cutting and the trees.
 await walk('w',880)
 await walk('a',384)
 await p.clock.resume()
 assert.equal(await hrLabel.isVisible(),true)
 assert.equal(await p.textContent('#xp'),'1/7 found')
 await p.reload()
 await p.waitForSelector('#mission')
 assert.equal(await hrLabel.isVisible(),true)
 await p.getByText('Enter HR [E]').waitFor()
 assert.equal(await p.isVisible('#journal'),false)
 await p.keyboard.press('e')
 await p.getByText('Module complete').waitFor()
 assert.equal(await p.locator('#body button').count(),0)
 await p.click('#close')
 await p.keyboard.press('e')
 await click('Sign the register')
 await p.getByText('Module complete').waitFor()
 await p.click('#close')
 assert.equal(await p.isVisible('#tools button:first-child + #journal'),true)
 await click('Notes')
 await p.fill('textarea','Example')
 await click('Save notes')
 await p.getByText('Saved',{exact:true}).waitFor()
 await p.reload()
 await click('Notes')
 assert.equal(await p.inputValue('textarea'),'Example')
 await p.click('#close')
 await click('Calculator')
 for(const k of ['6','×','7','='])await click(k)
 assert.equal(await p.textContent('output'),'42')
 await p.click('#close')
 await click('Stopwatch')
 await click('Start')
 await p.waitForTimeout(150)
 await click('Pause')
 assert.notEqual(await p.textContent('output'),'00:00.00')
 await p.click('#close')
 await click('Attributes')
 assert.equal(await p.locator('meter').count(),7)
 await p.keyboard.press('Escape')
 await click('Module')
 await p.getByText('D1M2 · '+hr.title,{exact:true}).waitFor()
 await p.keyboard.press('Escape')
 assert.equal(await hrLabel.isVisible(),true)
 const canvas=await p.locator('#world canvas').boundingBox()
 await p.mouse.click(canvas.x+110*canvas.width/600,canvas.y+225*canvas.height/360)
 await p.getByText('Enter Cutting [E]').waitFor()
 await p.click('#enter')
 assert.equal(await p.getAttribute('#world canvas','aria-label'),'Cutting floor')
 await p.click('#account')
 await p.click('#reset')
 await click('Restart')
 await p.waitForSelector('#skip')
 assert.equal(await hrLabel.isVisible(),false)
 // A mission-only character hands off to a zone on the same road.
 const first=gate.nodes.find(n=>n.type==='exploration')
 const second={...structuredClone(first),id:'walk',speaker:'Cross the road',target:'map_zone'}
 gate.nodes.push(second)
 first.target='map_supervisor'
 first.rules=[
  {target:'map_pass',required:true,label:'Pick up pass',need:'',give:'Gate pass',blocked:''},
  {target:first.target,required:true,label:'Meet supervisor',need:'Gate pass',give:'',blocked:'Show your gate pass.'}
 ]
 saved.inventory=[];saved.completed=[]
 first.choices[0].next=second.id
 gate.entities=[
  {id:'map_pass',type:'object',name:'Envelope',scope:first.id,x:148,y:304,message:'Your pass is inside.'},
  {id:first.target,type:'npc',name:'Supervisor',scope:first.id,x:108,y:304,message:'Proceed to the junction.',topics:[{question:'Where is my pass?',reply:'In the envelope.'}]},
  {id:second.target,type:'zone',name:'Checkpoint',scope:second.id,x:162,y:304,w:24,h:30,message:''}
 ]
 saved.outcome={module:gate.code,revision:gate.revision,node:first.id,status:'active'}
 await p.reload()
 await p.waitForSelector('#mission')
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+1500)))
 await walk('d',384)
 await p.clock.resume()
 await p.getByText('Talk to Supervisor [E]').waitFor()
 await p.keyboard.press('e')
 await p.getByText('Proceed to the junction.').waitFor()
 await click('Where is my pass?')
 await p.getByText('In the envelope.').waitFor()
 assert.ok(played.at(-1).topics.includes('Where is my pass?'))
 await click('Continue')
 await p.getByText('Show your gate pass.').waitFor()
 await click('Back to campus')
 async function step(key){
  await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+1500)))
  await walk(key,208)
  await p.clock.resume()
 }
 await step('d')
 await p.keyboard.press('e')
 await click('Collect Gate pass')
 await p.getByText('In inventory · Gate pass').waitFor()
 await click('Back to campus')
 await p.reload()
 await click('Inventory · 1')
 await p.locator('.inventoryItem').getByText('Gate pass').waitFor()
 await click('Back to campus')
 await step('a')
 await p.keyboard.press('e')
 await click('Continue')
 await p.getByText('Cross the road').waitFor()
 assert.equal(await p.isVisible('#enter'),false)
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+1500)))
 await walk('d',320)
 await p.clock.resume()
 await p.getByText('Module complete').waitFor()
 assert.equal(saved.outcome.status,'passed')
 const layout={assets:[],props:[],width:32,height:22,tiles:'g'.repeat(704),spawn:{x:10,y:17},buildings:[]}
 const door={id:'hr',name:'HR',x:6,y:5,w:7,h:5,side:'south',roof:'#357798',wall:'#ffeecc',portal:{id:'office',revision:7,arrival:layout.spawn}}
 gate.campus={id:'factory',revision:5,layout:{...layout,name:'Factory Map-1',buildings:[door]}}
 hr.campus={id:'office',revision:9,layout:{...layout,name:'Office - HR'}}
 hr.startEvent={after:gate.code,kind:'npc',target:'staff'}
 saved={story:hr,pendingStart:true,startedAt:Date.now()}
 await p.reload()
 await click('Exit to Factory Map-1 [E]')
 await p.getByLabel('Factory Map-1',{exact:true}).waitFor()
 await p.reload()
 await p.getByText('Enter HR [E]').waitFor()
 await p.keyboard.press('e')
 await p.getByLabel('Office - HR',{exact:true}).waitFor()
 await p.getByText('Exit to Factory Map-1 [E]').waitFor()
 assert.equal(saved.pendingStart,true)
}
}finally{await browser.close();await server.close()}
