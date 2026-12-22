export const places=['Cutting','Sewing','Printing','Embroidery','Store','HR','IE Office']
export const buildingList=story=>story.campus?(story.campus.layout.buildings||[]):places.map(name=>({id:name,name}))
export const hasBuilding=(story,id)=>buildingList(story).some(b=>b.id===id)
export const entityTypes={npc:'Character',object:'Object',sign:'Sign',zone:'Trigger zone'}
export const visibleEntities=(story,node)=> (story?.entities||[]).filter(e=>!e.scope||e.scope===node)
export const destination=(story,node)=>visibleEntities(story,node.id).find(e=>e.id===node.target)
export const attributes=['Respect','Communication','Integrity','Patience','Responsibility','Intelligence','Creativity']
export const blankScores=(base=0)=>Object.fromEntries(attributes.map(k=>[k,base]))
export const available=(choice,scores)=>Object.entries(choice.conditions).every(([k,min])=>(scores?.[k]??0)>=min)
export function advance(story,previous,choiceId,building){
 const scores={...blankScores(),...previous?.scores}
 let node=story.nodes.find(n=>n.id===(choiceId?previous?.node||story.start:story.start))
 let failed=false,delay=0
 const seen=new Set()
 while(choiceId||node.type==='condition'){
  if(node.type==='exploration'&&(node.target!==building||!node.remote&&!hasBuilding(story,building)&&!destination(story,node)))throw Error('Reach the mission target first.')
  if(seen.has(node.id))throw Error('Loop in dialogue')
  seen.add(node.id)
  const c=node.choices.find(c=>(node.type==='condition'||c.id===choiceId)&&available(c,scores))
  if(!c)throw Error('Choice unavailable. Reload to continue.')
  delay+=c.delaySeconds??0
  for(const k of attributes){
   const value=scores[k]+(c.effects[k]??0)
   if(value<0)failed=true
   scores[k]=Math.max(0,Math.min(50,value))
  }
  node=story.nodes.find(n=>n.id===c.next)
  choiceId=null
  if(failed)break
 }
 const status=failed||node.type==='game_over'?'failed':node.type==='complete'?'passed':'active'
 return {module:story.code,revision:story.revision,node:node.id,scores,status,speaker:node.speaker,nextModule:node.nextModule,
  readyAt:delay?Date.now()+delay*1000:null,
  reply:failed&&node.type!=='game_over'?'An attribute score fell below zero. Your employment ends here.':node.text}
}

const realSecondsPerGameMinute=5
export function gameClock(elapsedMs){
 const minutes=8*60+Math.floor(Math.max(0,elapsedMs)/(realSecondsPerGameMinute*1000))
 const hour=Math.floor(minutes/60)%24
 return 'Day '+(Math.floor(minutes/1440)+1)+' · '+(hour%12||12)+':'+String(minutes%60).padStart(2,'0')+(hour<12?' AM':' PM')
}
export function gameDuration(realSeconds){
 const total=Math.ceil(realSeconds*60/realSecondsPerGameMinute)
 const minutes=Math.floor(total/60),seconds=total%60
 return [minutes&&minutes+' game min',seconds&&seconds+' game sec'].filter(Boolean).join(' ')||'0 game sec'
}

export function countdown(container,deadline,done){
 const timer=document.createElement('p')
 timer.className='storyTimer'
 timer.textContent='.....'
 container.append(timer)
 function tick(){
  if(!timer.isConnected)return
  const left=deadline-Date.now()
  if(left<=0){timer.remove();done();return}
  setTimeout(tick,Math.min(1000,left))
 }
 tick()
}
