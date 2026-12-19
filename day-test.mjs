import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage({viewport:{width:1280,height:800}})
 p.setDefaultTimeout(6500)
 p.on('pageerror',console.error)
 await p.goto(process.argv[2])
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 await p.fill('input','Samira')
 await click('Read message')
 await click('Walk to HR')
 for(const [j,place] of ['HR','IE Office','Store','Cutting','Printing','Embroidery','Sewing','IE Office','IE Office'].entries()){
  console.log(place)
  if(j)await click('Visit '+place)
  await click('Enter '+place+' [E]')
  if(j===3){await click('Mina · Supervisor');await click('Talk to Mina [E]')}
  if(j)await p.locator('#body button').first().click()
  if(j===0){
   await click('Open joining form')
   await p.screenshot({path:'day-one.png'})
   const before=await p.locator('#clock').innerText()
   await p.selectOption('[name=course]','Textile engineering')
   await p.selectOption('[name=department]','Industrial Engineering')
   await p.selectOption('[name=mentor]','Mina')
   await p.fill('[name=goal]','Understand time studies')
   await p.check('[type=checkbox]')
   await click('Submit and collect ID')
   await p.getByText(/Check your assignment/).waitFor()
   assert.equal(await p.locator('#clock').innerText(),before)
   await p.selectOption('[name=mentor]','Arif')
   await click('Submit and collect ID')
   const minute=s=>Number(s.match(/:(\d+)/)[1])
   assert.equal(minute(await p.locator('#clock').innerText())-minute(before),15)
  }else if(j<7)await click('Record in journal')
  if(j===7){
   for(const name of ['Store','Cutting','Printing','Embroidery','Sewing','Submit route'])await p.locator('#body').getByRole('button',{name,exact:true}).click()
  }
 }
 await p.getByText('First shift complete',{exact:true}).waitFor()
 await p.reload()
 await p.getByText('First shift complete',{exact:true}).waitFor()
 assert.equal(await p.locator('#xp').innerText(),'250 XP')
 console.log('Career passed')
}finally{await browser.close()}

