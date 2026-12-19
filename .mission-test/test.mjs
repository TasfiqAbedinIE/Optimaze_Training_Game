import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
try{
await db.exec("create role anon; create role authenticated; create schema extensions; create function extensions.digest(text,text) returns bytea language sql as 'select sha256(convert_to($1,''UTF8''))'")
for(const f of ['schema','gameplay','questions','branching','timing','clock','missions']){
 console.log(f)
 await db.exec(fs.readFileSync(f+'.sql','utf8'))
}
await db.exec("insert into game_private.users(email,username,password_hash) values('test','user','test'); insert into game_private.sessions(token_hash,player) select extensions.digest('t','sha256'),id from game_private.users")
const call=async(a,p={})=>(await db.query("select public.game_story($1,'t',$2) as r",[a,JSON.stringify(p)])).rows[0].r
const doc=await call('play')
await db.query('select game_private.publish_story($1)',[JSON.stringify(doc)])
let r=await call('load')
const answer=(choice='a1',action='answer',building)=>call(action,{module:'D1M1',revision:r.story.revision,node:r.outcome?.node||r.story.start,choice,building})
r=await answer();r=await answer()
if(r.outcome.node==='welcome')r=await answer()
assert.match(r.outcome.node,/find_hr/)
await assert.rejects(answer())
await assert.rejects(call('continue'))
await assert.rejects(answer('a1','enter','Store'))
r=await answer('a1','enter','HR')
assert.equal(r.outcome.status,'passed')
r=await call('continue')
assert.equal(r.story.code,'D1M2')
assert.equal(r.checkpoint,'HR')
console.log('passed')
}catch(e){console.error(e.message,e.where,e.detail);process.exitCode=1}
await db.close()
