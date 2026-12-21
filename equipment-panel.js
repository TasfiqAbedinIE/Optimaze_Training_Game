import {activityEffects} from './activity-effects.js'
import {catalog,states} from './equipment.js'
import {metric} from './terrain.js'

export function equipmentPanel(panel,edit){
 panel.innerHTML=`<h3 id="machineName"></h3>
 <label>Equipment ID<input data-key="code" maxlength="24" required></label>
 <label>Operation<input data-key="operation" maxlength="80"></label>
 <label>Line / section<input data-key="line" maxlength="40"></label>
 <label>Make / model<input data-key="model" maxlength="60"></label>
 <label>Station status<select data-key="status">${states.map(s=>'<option>'+s+'</option>').join('')}</select></label>
 <div class="mbPair">
 <label>Cycle (sec)<input data-key="cycle" type="number" min="0" max="86400" step="0.01" required></label>
 <label>Operators<input data-key="staff" type="number" min="0" max="99" required></label></div>
 <p>Use 0 for an unmeasured cycle.</p>
 <div class="mbPair">
 <label>Width (tiles)<input data-key="w" type="number" min="1" max="16" required></label>
 <label>Depth (tiles)<input data-key="h" type="number" min="1" max="16" required></label></div>
 <b id="machineSize"></b>
 <label>Training notes<textarea data-key="notes" rows="3" maxlength="300"></textarea></label>
 <button data-act="turnMachine">Rotate equipment</button>
 <button data-act="copyMachine">Duplicate equipment</button>
 <button data-act="removeMachine">Delete equipment</button>`
 const fields=panel.querySelectorAll('[data-key]')
 for(const field of fields)field.onchange=()=>{
  const patch={}
  for(const input of fields){
   if(!input.reportValidity()){edit({});return}
   patch[input.dataset.key]=input.type==='number'?Number(input.value):input.value.trim()
  }
  edit(patch)
 }
 return (m,meters)=>{
  const opened=panel.querySelector('details')?.open
  panel.querySelector('details')?.remove()
  panel.hidden=!m?.machine
  if(panel.hidden)return
  activityEffects(panel,'Inspection attributes',m,effects=>edit({effects})).open=!!opened
  panel.querySelector('h3').textContent=catalog[m.machine][0]
  panel.querySelector('b').textContent=metric(m.w*meters)+' × '+metric(m.h*meters)+' · '+m.turn*90+'°'
  for(const field of fields)field.value=m[field.dataset.key]
 }
}
