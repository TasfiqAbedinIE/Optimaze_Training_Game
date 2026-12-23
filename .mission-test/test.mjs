import {campus as buildCampus,passable,itemBounds} from '../buildings.js'
import {garden,office as officeItems} from '../items.js'
import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
try{
await db.exec("create role anon; create role authenticated; create schema extensions; create function extensions.digest(text,text) returns bytea language sql as 'select sha256(convert_to($1,''UTF8''))'")
for(const f of ['schema','gameplay','questions','branching','timing','clock','missions','accounts-only','map-editor','interactions','map-builder','buildings','interiors','portals','camera-characters','map-version-deletion','equipment','responses','start-events','attributes','player-history','attribute-scale','zone-portals','activity-attributes','sequences','character-library','cross-map']){
 console.log(f)
 await db.exec(fs.readFileSync(f+'.sql','utf8'))
}
await db.exec("insert into game_private.users(email,username,password_hash) values('test','user','test'); insert into game_private.sessions(token_hash,player) select extensions.digest('t','sha256'),id from game_private.users")
const call=async(a,p={})=>(await db.query("select public.game_story($1,'t',$2) as r",[a,JSON.stringify(p)])).rows[0].r
await db.exec('set role anon')
assert.equal((await call('load')).editor,false)
assert.equal((await call('load')).outfit,null)
assert.ok((await call('outfit',{color:'Black'})).error)
assert.equal((await call('outfit',{color:'Teal'})).outfit,'Teal')
assert.equal((await call('load')).outfit,'Teal')
assert.ok((await call('responses')).error)
assert.equal((await call('publish',{})).error,'Editor access denied.')
assert.deepEqual((await call('load')).inventory,[])
await assert.rejects(db.query("select game_private.map_story('t','load','{}')"))
await db.exec('reset role')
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
const draft=await call('play',{code:'D1M1'})
const node=draft.nodes.find(n=>n.target==='HR'&&n.id===draft.nodes.find(n=>n.id==='welcome').choices[0].next)
node.rules=[
 {target:'Store',label:'Collect pass',effects:{Creativity:3},required:true,need:'',give:'Pass',blocked:''},
 {target:'Sewing',label:'Optional tour',required:false,need:'Pass',give:'',blocked:'Get a pass'},
 {target:'HR',label:'Register',required:true,need:'Pass',give:'ID',blocked:''}
]
const invalid=structuredClone(draft)
invalid.nodes.find(n=>n.id===node.id).rules[0].need='ID'
await assert.rejects(db.query('select game_private.publish_story($1)',[JSON.stringify(invalid)]))
await db.query('select game_private.publish_story($1)',[JSON.stringify(draft)])
await db.exec('set role anon')
r=await call('reset')
r=await answer();r=await answer();r=await answer()
assert.match((await answer('a1','enter','HR')).error,/required/)
assert.equal((await answer('a1','interact','Sewing')).error,'Get a pass')
await assert.rejects(answer('a1','interact','HR'))
await assert.rejects(answer('a1','interact','Printing'))
const beforeStore=r.outcome.scores.Creativity
for(let i=0;i<2;i++)await answer('a1','interact','Store')
assert.equal((await call('load')).outcome.scores.Creativity,beforeStore+3)
r=await call('load')
assert.deepEqual(r.inventory,['Pass'])
assert.deepEqual(r.completed,['Store'])
r=await answer('a1','enter','HR')
assert.deepEqual(r.inventory,['Pass','ID'])
assert.deepEqual(r.completed,[])
r=await call('continue')
assert.deepEqual(r.inventory,['Pass','ID'])
assert.equal(r.story.code,'D1M2')
assert.equal(r.checkpoint,'HR')
await db.exec('reset role')
const layout=await call('play',{code:'D1M1'})
const mission=layout.nodes.find(n=>n.type==='exploration'&&n.id===doc.nodes.find(n=>n.id==='welcome').choices[0].next)
mission.rules=[]
const publish=doc=>db.query('select game_private.publish_story($1)',[JSON.stringify(doc)])
mission.target='map_guide'
await assert.rejects(publish(layout))
layout.entities=[{id:mission.target,name:'Supervisor',type:'npc',x:118,y:304,message:'Welcome',scope:mission.id}]
await assert.rejects(publish({...layout,entities:[...layout.entities,...layout.entities]}))
await publish(layout)
assert.deepEqual((await call('play')).entities,layout.entities)
r=await call('reset')
assert.deepEqual(r.inventory,[])
r=await answer();r=await answer();r=await answer()
await assert.rejects(answer('a1','enter','HR'))
r=await answer('a1','enter','map_guide')
assert.equal(r.outcome.status,'passed')
const maps=async(action,payload={})=>(await db.query("select public.game_maps($1,'t',$2) result",[action,JSON.stringify(payload)])).rows[0].result
assert.ok((await maps('list')).error)
assert.ok((await maps('characters')).error)
await db.exec("update game_private.users set email='tasfiq.ipe.aust@gmail.com' where email='test'; insert into game_private.story_owner select id from game_private.users; set role anon")
assert.deepEqual((await maps('list')).maps,[])
const terrain={format:1,name:'Workshop',width:8,height:8,meters:0.5,tiles:'g'.repeat(64),assets:[],props:[{type:'tree',x:2.25,y:3}]}
await assert.rejects(maps('save',{layout:{...terrain,tiles:'x'.repeat(64)}}))
await assert.rejects(maps('save',{layout:{...terrain,props:[{type:'unknown',x:0,y:1}]}}))
await assert.rejects(db.query('select * from game_private.maps'))
await assert.rejects(maps('save',{layout:{...terrain,camera:{mode:'fixed',zoom:900,follow:'center'}}}))
await assert.rejects(maps('save',{layout:{...terrain,characters:[{type:'npc',role:'Admin'}]}}))
const {id}=await maps('save',{layout:terrain})
assert.equal((await maps('open',{id})).layout.meters,0.5)
assert.equal((await maps('publish',{id,revision:1})).published,1)
assert.equal((await maps('save',{id,revision:1,layout:{...terrain,name:'New'}})).revision,2)
assert.ok((await maps('save',{id,revision:1,layout:terrain})).error)
assert.deepEqual((await maps('version',{id,version:1})).layout,terrain)
assert.equal((await maps('open',{id})).layout.name,'New')
assert.equal((await maps('publish',{id,revision:2})).versions.length,2)
const office={id:'map_office',name:'HR',kind:'Office',x:2,y:2,w:3,h:3,roof:'#124456',wall:'#577534',side:'south'}
const officeMap={...terrain,buildings:[office],spawn:{x:1,y:7}}
for(const bad of [
 {...officeMap,tiles:'w'.repeat(64)},
 ...[terrain,officeMap,{...terrain,spawn:{x:1,y:1},tiles:'X'.repeat(64)}].map(interior=>({...officeMap,buildings:[{...office,interior}]})),
 {...officeMap,spawn:{x:3,y:3}},
 {...officeMap,buildings:[{...office,side:'inside'}]},
 {...officeMap,buildings:[{...office,x:8}]},
 {...officeMap,buildings:[office,{...office,id:'map_duplicate',name:'Storage'}]}
])await assert.rejects(maps('save',{layout:bad}))
const machine={id:'eq_1',code:'A01',machine:'lock',turn:0,x:1,y:1,w:2,h:1,status:'Running',line:'1',operation:'Hem',staff:1,cycle:14.5,notes:'',model:''}
for(const bad of [{x:7},{y:7,x:0},{machine:'unknown'},{cycle:-1},{staff:1.5},{turn:4},{code:''}])
 await assert.rejects(maps('save',{layout:{...terrain,machines:[{...machine,...bad}]}}))
for(const bad of [{x:3},{code:'A02'}])await assert.rejects(maps('save',{layout:{...terrain,machines:[machine,{...machine,id:'eq_2',...bad}]}}))
await assert.rejects(maps('save',{layout:{...officeMap,machines:[{...machine,x:3,y:5}]}}))
const shop=await maps('save',{layout:{...terrain,machines:[machine]}})
await maps('publish',{id:shop.id,revision:1})
assert.deepEqual((await maps('version',{id:shop.id,version:1})).layout.machines,[machine])
const portal={id,revision:1,arrival:{x:2.5,y:2.5}}
const linked=p=>({...officeMap,buildings:[{...office,portal:p}]})
for(const bad of [{...portal,revision:99},{...portal,arrival:{x:-1,y:2}},null])
 await assert.rejects(maps('save',{layout:linked(bad)}))
const gate={id:'zone_test',x:3,y:4,w:2,h:1,portal:{...portal,name:'Workshop',twoWay:true,fade:500}}
const pathMap={...terrain,zonePortals:[gate]}
for(const zones of [[gate,gate],[{...gate,x:7}],[{...gate,x:0,y:7}],[{...gate,portal:{...gate.portal,revision:999}}]])
 await assert.rejects(maps('save',{layout:{...terrain,zonePortals:zones}}))
const pathDraft=await maps('save',{layout:pathMap})
assert.deepEqual(pathDraft.layout.zonePortals,[gate])
await maps('save',{id:pathDraft.id,revision:1,layout:terrain})
const dest=await maps('save',{layout:linked(portal)})
const remove=(id,revision,version)=>maps('delete_version',{id,revision,version})
assert.match((await remove(id,2,1)).error,/draft/)
await maps('publish',{id:dest.id,revision:1})
await maps('save',{id:dest.id,revision:1,layout:terrain})
assert.match((await remove(id,2,1)).error,/portal/)
assert.match((await remove(id,2,2)).error,/older/)
await maps('save',{id,revision:2,layout:terrain})
await maps('publish',{id,revision:3})
assert.match((await remove(id,2,2)).error,/another tab/)
assert.deepEqual((await remove(id,3,2)).versions,[3,1])
assert.ok((await maps('version',{id,version:2})).error)
assert.deepEqual((await maps('open',{id})).layout,terrain)
await assert.rejects(maps('save',{layout:linked({...portal,id:dest.id})}))
const connected=linked({...portal,id:dest.id,arrival:{x:1,y:7}})
const campus=await maps('save',{layout:connected})
const custom=await call('play',{code:'D1M1'})
custom.campus={id:campus.id,revision:1}
const missions=custom.nodes.filter(n=>n.type==='exploration')
for(const m of missions)m.target=office.id
custom.entities=[]
missions[0].rules=[{target:office.id,label:'Visit HR',required:true,need:'',give:'ID',blocked:''}]
await assert.rejects(call('publish',custom))
await maps('publish',{id:campus.id,revision:1})
await assert.rejects(call('publish',{...custom,entities:[{id:'map_box',type:'object',x:50,y:50,name:'Box',scope:'',message:''}]}))
await assert.rejects(call('publish',{...custom,campus:null}))
await call('publish',custom)
await maps('save',{id:campus.id,revision:1,layout:terrain})
await maps('publish',{id:campus.id,revision:2})
assert.match((await remove(campus.id,2,1)).error,/D1M1/)
const assigned=(await call('play')).campus
assert.deepEqual(assigned.layout,connected)
assert.deepEqual(assigned.destinations[id+':1'],terrain)
assert.deepEqual(assigned.destinations[dest.id+':1'],linked(portal))
const routeDoc=(await call('editor')).stories.find(s=>s.code==='D1M1')
const remoteNode=routeDoc.nodes.find(n=>n.id===node.id)
remoteNode.target='map_remote'
remoteNode.rules=[]
const remote=remoteNode.remote={map:dest.id,revision:1,parent:'',trail:[office.id],name:'Workshop',kind:'building',id:office.id,label:'HR'}
remote.trail=['missing']
await assert.rejects(call('publish',routeDoc))
remote.trail=[office.id]
await call('publish',routeDoc)
r=await call('reset')
r=await answer();r=await answer();r=await answer()
assert.deepEqual(r.story.nodes.find(n=>n.id===remoteNode.id).remote,remote)
assert.ok((await answer('a1','enter','map_remote')).error)
const reach={module:'D1M1',revision:r.story.revision,node:r.outcome.node,choice:'a1',building:'map_remote',destination:remote,x:56,y:92}
assert.ok((await call('enter',{...reach,x:5})).error)
assert.equal((await call('enter',reach)).outcome.status,'passed')
const quizDoc=(await call('editor')).stories.find(s=>s.code==='D1M1')
const choice=(next,i=1)=>({id:'a'+i,answer:'Next',effects:{Respect:0,Communication:0,Integrity:0,Patience:0,Responsibility:0},conditions:{},delaySeconds:0,next})
const field=(format,options=[])=>({format,options,label:format,required:true})
const make=(id,kind,fields,key,next)=>({id,speaker:'Training',text:id,type:key?'question':'dialogue',response:{kind,fields,key},choices:key?[choice(next),choice('wrong',2)]:[choice(next)]})
quizDoc.start='survey'
quizDoc.entities=[]
quizDoc.nodes=[make('survey','form',[field('date'),field('number'),field('select',['A','B'])],'','explain'),make('explain','written',[field('paragraph')],'HR','quiz'),make('quiz','quiz',[field('radio',['Yes','No'])],'Yes','done'),...['wrong','done'].map(id=>({id,type:'complete',text:id,speaker:'Training',choices:[]}))]
const published=await call('publish',quizDoc)
assert.equal(published.stories.find(s=>s.code==='D1M1').nodes[2].response.key,'Yes')
const current=await call('reset')
assert.equal(current.story.nodes[2].response.key,undefined)
const submit=(node,answers)=>call('answer',{module:'D1M1',revision:current.story.revision,node,answers,choice:'a1'})
for(const bad of [undefined,[],['2025-02-30','3','B'],['2025-01-01','abc','B'],['2025-01-01','2','C']])assert.ok((await submit('survey',bad)).error)
assert.equal((await submit('survey',['2025-01-01','3','B'])).outcome.node,'explain')
assert.ok((await submit('explain',[' '])).error)
assert.equal((await submit('explain',[' hr '])).outcome.node,'quiz')
assert.ok((await submit('quiz',['Other'])).error)
assert.equal((await submit('quiz',['No'])).outcome.node,'wrong')
const submissions=await call('responses',{code:'D1M1'})
assert.deepEqual(submissions.rows.map(s=>s.correct),[false,true,null])
await assert.rejects(db.query('select * from game_private.submissions'))
await assert.rejects(db.query("select game_private.story_before_responses('t','load','{}')"))
const training=(await call('editor')).stories.find(s=>s.code==='D1M1')
const teacher={id:'map_staff',name:'Ms. Farzana',type:'npc',x:32,y:32,scope:'',message:'',walk:{speed:16,pause:1,mode:'back',points:[{x:88,y:32}]}}
const staff={...teacher,walk:undefined,role:'Employee',id:'actor_reception',x:80,y:40,topics:[
 {question:'Help?',reply:'Yes',effects:{Intelligence:2}},{question:'Ignore',reply:'No',effects:{Integrity:-2}}]}
await assert.rejects(maps('save',{layout:{...terrain,characters:[{...staff,effects:{Other:5}}]}}))
const officeDraft=await maps('save',{layout:{...terrain,characters:[staff]}})
await maps('publish',{id:officeDraft.id,revision:1})
training.campus={id:officeDraft.id,revision:1}
teacher.topics=[{question:'Where?',reply:'Here'}]
const colleague={...teacher,id:'map_colleague',name:'Operator',x:96,y:96,walk:undefined,effects:{Patience:2},topics:[
 {question:'Hi',reply:'Hello',effects:{Communication:4}},{question:'Bye',reply:'Goodbye',effects:{Communication:8}}]}
training.entities=[teacher,colleague]
training.nodes=[{id:'start',speaker:'HR',text:'Sign here',type:'dialogue',choices:[choice('done')]},training.nodes.at(-1)]
training.start='start'
training.nodes[0].choices[0].effects.Respect=1
training.nodes[0].choices[0].effects.Creativity=75
training.startEvent={kind:'npc',target:'map_staff',repeat:true}
await assert.rejects(call('publish',{...training,startEvent:{kind:'npc',target:'missing'}}))
await assert.rejects(call('publish',{...training,entities:[{...teacher,walk:{...teacher.walk,points:[{x:9999,y:0}]}}]}))
await call('publish',training)
let pending=await call('reset')
assert.equal(pending.pendingStart,true)
assert.deepEqual((await call('history')).played,[])
const ask={entity:colleague.id,module:'D1M1',revision:pending.story.revision,runId:pending.startedAt}
assert.equal((await call('inspect',ask)).outcome.scores.Patience,2)
for(const question of ['Hi','Hi','Bye'])assert.equal((await call('topic',{...ask,question})).outcome.scores.Communication,4)
assert.equal((await call('load')).pendingStart,true)
assert.deepEqual((await call('history')).played[0].topics,['Hi','Bye'])
assert.equal((await call('topic',{...ask,entity:staff.id,question:'Help?'})).outcome.scores.Intelligence,2)
assert.ok((await call('topic',{...ask,entity:staff.id,question:'Help?',trail:['fake']})).error)
pending=await call('reset')
assert.equal((await call('topic',{...ask,entity:staff.id,question:'Ignore',runId:pending.startedAt})).outcome.status,'failed')
assert.equal((await call('load')).pendingStart,false)
pending=await call('reset')
const req={module:'D1M1',node:'start',choice:'a1',revision:pending.story.revision,kind:'npc',target:teacher.id}
assert.ok((await call('answer',req)).error)
assert.ok((await call('activate',{...req,target:'fake'})).error)
assert.equal((await call('activate',req)).pendingStart,false)
assert.equal((await call('load')).pendingStart,false)
const topic={module:'D1M1',revision:req.revision,entity:teacher.id,question:'Where?',runId:pending.startedAt}
assert.ok((await call('topic',{...topic,question:'fake'})).error)
assert.ok((await call('topic',topic)).saved)
assert.deepEqual((await call('history')).played[0].topics,['Sign here','Where?'])
await assert.rejects(db.query('select * from game_private.played_topics'))
await db.exec("reset role; insert into game_private.sessions(token_hash,player) select extensions.digest('second','sha256'),player from game_private.sessions where token_hash=extensions.digest('t','sha256'); insert into game_private.users(email,username,password_hash) values('other','other','test'); insert into game_private.sessions(token_hash,player) select extensions.digest('other','sha256'),id from game_private.users where email='other'; set role anon")
const historyFor=async token=>(await db.query("select public.game_story('history',$1,'{}') as h",[token])).rows[0].h
assert.deepEqual(await historyFor('second'),await call('history'))
assert.deepEqual((await historyFor('other')).played,[])
assert.ok((await historyFor('invalid')).expired)
assert.equal((await call('answer',req)).outcome.scores.Respect,1)
assert.equal((await call('load')).outcome.scores.Creativity,50)
assert.equal((await call('replay',req)).outcome,null)
assert.equal((await call('answer',req)).outcome.scores.Respect,1)
await assert.rejects(db.query("select game_private.story_before_events('t','load','{}')"))
for(const kind of ['zone','object','map']){
 training.revision++
 training.startEvent={kind,target:kind==='map'?'':teacher.id}
 training.entities=kind==='map'?[]:[{...teacher,topics:undefined,walk:undefined,type:kind,w:24,h:24}]
 await call('publish',training)
 assert.equal((await call('reset')).pendingStart,kind!=='map')
}
const scenario=(await call('editor')).stories.find(s=>s.code==='D1M1')
scenario.sequence=[{kind:'score',effects:{Respect:4}},{kind:'wait',x:48,y:48,w:16,h:16},{kind:'next',code:'D1M2'}]
await assert.rejects(call('publish',{...scenario,sequence:[{kind:'next',code:'D1M1'}]}))
await assert.rejects(call('publish',{...scenario,sequence:[{kind:'walk',actor:'ghost',x:32,y:32,speed:48}]}))
await call('publish',scenario)
const loaded=await call('reset')
const step={module:'D1M1',revision:loaded.story.revision,runId:loaded.startedAt,x:10,y:10,step:0}
assert.ok((await call('sequence',step)).error)
const passed=await call('answer',{...step,node:'start',choice:'a1'})
assert.equal(passed.outcome.status,'passed')
assert.ok((await call('continue')).error)
assert.ok((await call('sequence',{...step,step:2})).error)
assert.equal((await call('sequence',step)).outcome.scores.Respect,5)
assert.ok((await call('sequence',step)).error)
assert.equal((await call('load')).outcome.sequenceStep,1)
assert.ok((await call('sequence',{...step,step:1})).error)
assert.equal((await call('sequence',{...step,step:1,x:48,y:48})).outcome.sequenceStep,2)
assert.equal((await call('sequence',{...step,step:2})).story.code,'D1M2')
const profile={name:'Farzana',role:'Employee',department:'HR',designation:'Officer',uniform:'#125577',hair:'#443322',skin:'#eec799',gender:'Female',accessory:'Glasses'}
const saved=await maps('save_character',{profile,defaults:{message:'Welcome'}})
assert.ok(saved.id)
const shared={...staff,...profile,profileId:saved.id,message:'Local map conversation'}
const draftStaff=await maps('save',{layout:{...terrain,characters:[shared]}})
await maps('publish',{id:draftStaff.id,revision:1})
const modules=(await call('editor')).stories
for(const m of modules.filter(m=>['D1M1','D1M2'].includes(m.code))){
 m.entities.push({...teacher,walk:undefined,profileId:saved.id,id:'map_library',message:'Hello '+m.code})
 await call('publish',m)
}
const library=await maps('characters')
assert.ok(library.existing.some(e=>e.actor.id===staff.id))
assert.ok(library.profiles[0].uses.length>=4)
assert.ok((await maps('delete_character',saved)).error)
const edit=await maps('save_character',{...saved,profile:{...profile,name:'Ms. Farzana',role:'Manager'}})
assert.equal(edit.revision,2)
assert.ok((await maps('save_character',saved)).error)
for(const code of ['D1M1','D1M2']){
 const actor=(await call('play',{code})).entities.find(e=>e.id==='map_library')
 assert.equal(actor.name,'Ms. Farzana')
 assert.equal(actor.message,'Hello '+code)
 assert.equal(actor.role,'Manager')
}
const actor=(await maps('version',{id:draftStaff.id,version:1})).layout.characters[0]
assert.equal(actor.name,'Ms. Farzana')
assert.equal(actor.message,'Local map conversation')
await assert.rejects(db.query('select * from game_private.character_library'))
await assert.rejects(maps('save',{layout:{...terrain,characters:[{...shared,profileId:'missing'}]}}))
// A module running in an office can target a point on its parent campus.
const parent=(await call('editor')).stories.find(s=>s.code==='D1M2')
parent.campus={id:campus.id,revision:1}
parent.entities=[]
parent.nodes=[{id:'hello',type:'dialogue',speaker:'HR',text:'Welcome',choices:[choice('end')]},{id:'end',type:'complete',speaker:'HR',text:'Done',choices:[]}]
parent.start='hello'
parent.startEvent={kind:'auto'}
await call('publish',parent)
const source=(await call('editor')).stories.find(s=>s.code==='D1M1')
source.sequence=[]
source.startEvent={kind:'auto'}
source.campus={id:dest.id,revision:1}
source.entities=[]
source.start='hello'
const mark={parent:'D1M2',map:campus.id,revision:1,trail:[],name:'Workshop',kind:'zone',label:'Zone',id:'',x:6,y:6}
source.nodes=[{...parent.nodes[0],choices:[choice('go')]},{id:'go',type:'exploration',speaker:'Travel',text:'Exit',target:'map_remote',remote:mark,choices:[choice('end')]},parent.nodes[1]]
await call('publish',source)
r=await call('reset')
r=await answer()
const arrive={...reach,node:'go',revision:r.story.revision,destination:mark,x:104,y:104}
assert.ok((await call('enter',{...arrive,y:16})).error)
assert.equal((await call('enter',arrive)).outcome.status,'passed')
await maps('save',{id:campus.id,revision:2,layout:connected})
await maps('publish',{id:campus.id,revision:3})
await db.exec('reset role')
await db.exec(fs.readFileSync('live-maps.sql','utf8'))
await db.exec(fs.readFileSync('item-library.sql','utf8'))
await db.exec(fs.readFileSync('item-settings.sql','utf8'))
await db.exec(fs.readFileSync('map-exits.sql','utf8'))
await db.exec('set role anon')
const exitPortal={...gate.portal,twoWay:false,exit:{label:'Main exit',activation:'manual',visible:true}}
const exitMap={...terrain,zonePortals:[{...gate,x:0,y:7,w:1,portal:exitPortal}]}
assert.deepEqual((await maps('save',{layout:exitMap})).layout.zonePortals,exitMap.zonePortals)
for(const change of [{label:''},{activation:'auto'},{activation:'unknown'},{visible:'true'}]){
 const bad={...exitMap,zonePortals:[{...exitMap.zonePortals[0],portal:{...exitPortal,exit:{...exitPortal.exit,...change}}}]}
 await assert.rejects(maps('save',{layout:bad}))
}
const currentCampus=async()=> (await call('play',{code:'D1M2'})).campus
assert.equal((await currentCampus()).revision,3)
assert.equal((await call('play')).nodes.find(n=>n.id==='go').remote.revision,3)
assert.equal((await currentCampus()).destinations[dest.id+':1'].buildings[0].portal.revision,3)
await maps('save',{id:dest.id,revision:2,layout:{...linked(portal),name:'New floor'}})
assert.equal((await currentCampus()).layout.buildings[0].portal.revision,1)
assert.equal((await maps('publish',{id:dest.id,revision:3})).published,3)
assert.equal((await currentCampus()).layout.buildings[0].portal.revision,3)
assert.equal((await call('play')).campus.revision,3)
assert.equal((await maps('version',{id:campus.id,version:3})).layout.buildings[0].portal.revision,1)
await maps('save',{id:dest.id,revision:3,layout:{...linked(portal),spawn:{x:6,y:6},tiles:'g'.repeat(56)+'wwgggggg'}})
assert.match((await maps('publish',{id:dest.id,revision:4})).error,/not published/)
assert.equal((await maps('open',{id:dest.id})).published,3)
const fixed=(await call('editor')).stories.find(s=>s.code==='D1M1')
fixed.campus.pinned=true
await call('publish',fixed)
const fork=await maps('save',{layout:{...pathMap,zonePortals:[{...gate,x:5,y:6}],buildings:[{...office,portal:{...portal,pinned:true}}]}})
assert.equal((await maps('open',{id:fork.id})).layout.buildings[0].portal.revision,1)
assert.equal((await maps('open',{id:fork.id})).layout.zonePortals[0].portal.revision,3)
await maps('save',{id:dest.id,revision:4,layout:linked(portal)})
assert.equal((await maps('publish',{id:dest.id,revision:5})).published,5)
assert.equal((await call('play')).campus.revision,3)
assert.equal((await currentCampus()).layout.buildings[0].portal.revision,5)
const props=Object.keys({...garden,...officeItems}).map((type,i)=>({type,x:i%8+.5,y:Math.floor(i/8)+.5}))
assert.equal(props.length,32)
for(const buildingNames of ['approach','always','hidden']){
 const draft=await maps('save',{layout:{...officeMap,buildingNames,props}})
 const published=await maps('publish',{id:draft.id,revision:1})
 assert.equal(published.layout.buildingNames,buildingNames)
 assert.deepEqual(published.layout.props,props)
}
await assert.rejects(maps('save',{layout:{...terrain,buildingNames:'bad'}}))
await assert.rejects(maps('save',{layout:{...terrain,props:[{type:'unlisted',x:1,y:1}]}}))
const prop={type:'sofa',x:4,y:5,width:40,height:20,scale:120,turn:1,solid:true}
const sign={id:'actor_sign-road',type:'sign',scope:'',name:'Road',message:'HR to the left',x:24,y:24}
const furnished={...terrain,props:[prop],signs:[sign]}
assert.equal(itemBounds(prop).h,3)
assert.equal(passable(furnished,4,4),false)
assert.equal(passable(furnished,2.5,4),true)
assert.equal(passable({...furnished,props:[{...prop,solid:false}]},4,4),true)
const level=buildCampus(furnished),path=level.route(16,64,112,64)
assert.ok(path.length&&path.every(([x,y])=>level.clear(x,y)))
const roomMap=await maps('save',{layout:furnished})
const version=await maps('publish',{id:roomMap.id,revision:1})
assert.deepEqual(version.layout.signs,[sign])
assert.deepEqual(version.layout.props,[prop])
await assert.rejects(maps('save',{layout:{...furnished,spawn:{x:4,y:4}}}))
await assert.rejects(maps('save',{layout:{...furnished,props:[{...prop,turn:9}]}}))
await assert.rejects(maps('save',{layout:{...furnished,signs:[{...sign,x:500}]}}))
await db.exec('reset role')
console.log('passed')
}catch(e){console.error(e.message,e.where,e.detail);process.exitCode=1}
await db.close()
