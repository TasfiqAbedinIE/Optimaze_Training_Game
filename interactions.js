import {buildingList,visibleEntities} from './story.js'

export const ruleAt=(node,id)=>node?.rules?.find(r=>r.target===id)
export const targetName=(story,id)=>story.entities?.find(e=>e.id===id)?.name||buildingList(story).find(b=>b.id===id)?.name||id
export const objectives=node=>node?.rules?.filter(r=>r.target!==node.target)||[]
export function blockedReason(node,id,{inventory=[],completed=[]}){
 const rule=ruleAt(node,id)
 if(rule?.need&&!inventory.includes(rule.need))return rule.blocked||'You need '+rule.need+'.'
 if(id===node.target){
  const pending=objectives(node).filter(r=>r.required&&!completed.includes(r.target))
  if(pending.length)return 'Complete first · '+pending.map(r=>r.label).join(', ')
 }
 return ''
}
// Preview and browser test fixtures only. The live RPC awards items itself.
export function simulate(node,id,state){
 const error=blockedReason(node,id,state)
 if(error)return error
 const rule=ruleAt(node,id)
 if(rule?.give&&!state.inventory.includes(rule.give))state.inventory.push(rule.give)
 if(id===node.target)state.completed=[]
 else if(!state.completed.includes(id))state.completed.push(id)
 return ''
}
export function validateInteractions(story){
 for(const entity of story.entities||[]){
  if(entity.topics?.some(t=>!t.question.trim()||!t.reply.trim()))return 'Finish the conversation for '+entity.name+'.'
 }
 for(const n of story.nodes){
  if(!n.rules?.length)continue
  const ids=new Set([...buildingList(story).map(b=>b.id),...visibleEntities(story,n.id).map(e=>e.id)])
  for(const rule of n.rules){
   if(!ids.delete(rule.target))return 'Choose distinct, visible interaction targets in '+n.id+'.'
   if(!rule.label.trim())return 'Write an objective for '+n.id+'.'
   if(rule.target===n.target&&!rule.required)return 'The final destination must be required.'
  }
  const available=new Set(['',...n.rules.map(r=>r.need).filter(item=>!n.rules.some(r=>r.give===item))])
  for(let i=0;i<n.rules.length;i++){
   for(const r of objectives(n))if(available.has(r.need))available.add(r.give)
  }
  if(n.rules.some(r=>!available.has(r.need)))return 'In '+n.id+', an item is locked behind its own requirement or the final destination.'
 }
}
