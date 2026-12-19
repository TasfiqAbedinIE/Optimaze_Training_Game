import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'
const server=await preview({preview:{host:'127.0.0.1',port:4201,strictPort:true}})
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({viewport:{width:375,height:700}})
 page.setDefaultTimeout(4000)
 const calls=[]
 const story=JSON.parse((await import('node:fs')).readFileSync('test-story.json'))
 const {advance}=await import('./story.js')
 story.nodes[0].choices[0].delaySeconds=2
 let saved={notes:"",story}
 await page.route("**/rpc/game_story",route=>{
  const {action,payload}=route.request().postDataJSON()
  if(action==="answer")saved.outcome=advance(story,saved.outcome,payload.choice)
  if(action==="reset")saved.outcome=null
  return route.fulfill({json:saved})
 })
 await page.route('**/rpc/game_account',route=>{
  calls.push(route.request().postDataJSON())
  return route.fulfill({json:{id:'test',username:'Samira',email:'test@example.invalid',missions:calls.at(-1).op==='reset_all'?[]:calls.at(-1).op==='reset_last'?[3]:[3,1],token:'mock'}})
 })
 await page.goto('http://127.0.0.1:4201/')
 await page.waitForSelector('#auth')
 for(const [width,height] of [[1366,768],[375,700]]){
  await page.setViewportSize({width,height})
  assert.deepEqual(await page.locator('dialog').boundingBox(),{x:0,y:0,width,height})
  assert.equal(await page.textContent('h1'),'Optimizar - The Game')
  assert.equal(await page.isVisible('#close'),false)
  assert.ok(await page.locator('dialog').evaluate(el=>el.scrollWidth===el.clientWidth))
 }
 await page.click('#reveal')
 assert.equal(await page.getAttribute('#password','type'),'text')
 await page.click('text=Sign up')
 assert.equal(await page.getAttribute('#password','type'),'password')
 await page.fill('[name=player]',' Samira ')
 async function submit(){
  await page.fill('[name=mail]','test@example.invalid')
  const password=page.locator('[name=pw]')
  await password.fill('test123')
  assert.equal(await password.evaluate(input=>input.checkValidity()),false)
  await password.fill('test1234')
  await page.click('#auth [type=submit]')
  await page.click('#skip')
  await page.waitForSelector('#chat article')
  assert.equal(await page.locator('dialog[open]').count(),0)
 }
 await submit()
 assert.equal(calls[0].game_name,"Samira")
 await page.locator("#body button").first().click()
 await page.locator('.storyTimer').waitFor()
 assert.equal(await page.textContent('.storyTimer'),'.....')
 const due=saved.outcome.readyAt
 await page.reload()
 await page.locator('.storyTimer').waitFor()
 assert.equal(await page.textContent('.storyTimer'),'.....')
 assert.equal(saved.outcome.readyAt,due)
 await page.getByText(/Your ID checks out/).waitFor()
 assert.ok(Date.now()>=due)
 assert.equal(await page.getByText('Story editor').count(),0)
 await page.locator("#body button").first().click()
 await page.click("text=Explore campus")
 await page.reload()
 await page.click("#account")
 await page.click("#reset")
 await page.getByRole("button",{name:"Restart",exact:true}).click()
 await page.click('#skip')
  await page.waitForSelector('#chat article')
  assert.equal(await page.locator('dialog[open]').count(),0)
 assert.equal(saved.outcome,null)
 await page.click("text=Sign out")
 await page.waitForSelector("#auth")
 assert.deepEqual(calls.map(c=>c.op),["signup","restore","restore","logout"])
}finally{await browser.close();await server.close()}
