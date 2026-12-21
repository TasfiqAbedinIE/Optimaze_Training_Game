import {attributes} from './story.js'

export function activityEffects(parent,title,item,save=effects=>item.effects=effects){
 const details=document.createElement('details'),summary=document.createElement('summary')
 const grid=document.createElement('div'),hint=document.createElement('small')
 const values={...item.effects}
 const refresh=()=>{
  const changes=attributes.filter(k=>values[k]).map(k=>k+' '+(values[k]>0?'+':'')+values[k])
  summary.textContent=title+' · '+(changes.join(', ')||'No changes')
 }
 grid.className='numbers'
 hint.textContent='Applied once per module attempt. Negative totals end the game.'
 for(const key of attributes){
  const label=document.createElement('label'),input=document.createElement('input')
  label.textContent=key
  input.type='number';input.min=-9999;input.max=9999;input.value=values[key]||0
  input.oninput=()=>{
   values[key]=Math.max(-9999,Math.min(9999,Math.trunc(Number(input.value))))
   refresh()
   if(!item.machine)save({...values})
  }
  input.onchange=()=>{
   input.value=values[key]||0
   if(item.machine)save({...values})
  }
  label.append(input);grid.append(label)
 }
 refresh();details.append(summary,hint,grid);parent.append(details)
 return details
}
