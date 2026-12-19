import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {preview} from 'vite'
const server=await preview({preview:{host:'127.0.0.1',port:4199,strictPort:true}})
const browser=await chromium.launch({channel:'chrome'})
try{
const p=await browser.newPage({viewport:{width:1280,height:800}})
p.setDefaultTimeout(6000)
p.on('pageerror',console.error)
await p.goto(process.argv[2]||'http://127.0.0.1:4199/')
await p.click('#practice')
await p.waitForTimeout(500)
await p.screenshot({path:'preview.png'})
for(const [width,height] of [[375,812],[844,390],[1280,800]]){
 await p.setViewportSize({width,height})
 await p.click('#help')
 await p.getByRole('heading',{name:'How to play'}).waitFor()
 await p.keyboard.press('Escape')
 const box=await p.locator('section').boundingBox()
 assert.equal(box.width,width)
 assert.equal(box.height+box.y,height)
}
await p.keyboard.down('ArrowRight')
await p.waitForTimeout(550)
await p.keyboard.up('ArrowRight')
assert.equal(await p.locator('#enter').isVisible(),false)
await p.click('section button.active')
for(let n of [30,0.69,10,null,255]){
 await p.locator('#enter').waitFor()
 console.log(await p.locator('#enter').innerText())
 if(n===30){
  await p.keyboard.press('e')
  await p.waitForTimeout(300)
  await p.screenshot({path:'cutting-preview.png'})
  await p.getByRole('button',{name:'Exit',exact:true}).click()
  await p.getByText('Leave Cutting [E]').click()
  await p.getByText('Enter Cutting [E]').click()
  await p.keyboard.down('ArrowUp')
  await p.getByText('Talk to Mina [E]').waitFor()
  await p.keyboard.up('ArrowUp')
  await p.keyboard.press('e')
  await p.getByText('Go to Table 01',{exact:true}).click()
  await p.getByText('Inspect Table 01 [E]').click()
  for(let j=1;j<=5;j++)await p.getByText('Read lap '+j).click()
  await p.getByText('Calculate average').click()
 }
 else await p.click('#enter')
 if(n)await p.fill('input',String(n))
 else {await p.click('#bars button:first-of-type');await p.click('#bars button:nth-of-type(2)')}
 await p.click('form>button')
 await p.click('#body>button')
}
await p.reload()
await p.click('#practice')
await p.getByText('500 XP').waitFor()
assert.equal(await p.locator('section button.active').count(),0)
console.log('Shift passed')
}finally{await browser.close();server.httpServer.close()}



