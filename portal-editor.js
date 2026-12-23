import {atZone} from './zone-portals.js'
import {campusCanvas} from './terrain.js'
import {spawnPoint,passable,entrance} from './buildings.js'

export function arrivalIssue(layout,{x,y}){
 if(atZone(layout,x,y)&&atZone(layout,x,y).portal.exit?.activation!=='manual')return 'Choose an arrival point outside other portals.'
 if(!passable(layout,x,y))return 'Choose walkable ground.'
 for(const b of layout.buildings||[]){
  const [a,c]=entrance(b)
  if((b.portal||b.interior)&&Math.hypot(a-x,c-y)<1.6)return 'Move the return point away from another door.'
 }
}

export function portalEditor(root,rpc,source,building,apply){
 const modal=document.createElement('dialog')
 modal.id='portalEditor'
 modal.setAttribute('aria-labelledby','portalTitle')
 modal.innerHTML=`
 <h2 id="portalTitle"></h2>
 <p>Press E at this door to travel. Press E at the arrival point to come back.</p>
 <div class="mbPair">
 <label>Destination map<select id="destinationMap"></select></label>
 <label>Published version<select id="destinationVersion"></select></label>
 </div>
 <canvas aria-label="Choose arrival on destination map" hidden></canvas>
 <div class="mbTools"><button id="useStart">Use player start</button><span id="arrivalText"></span></div>
 <p role="status"></p>
 <div class="mbTools"><button id="unlink">Remove link</button><button id="cancelPortal">Cancel</button><button class="gold" id="linkPortal">Link map</button></div>`
 root.append(modal)
 const $=q=>modal.querySelector(q),map=$('#destinationMap'),version=$('#destinationVersion')
 const link=$('#linkPortal'),status=$('[role=status]'),canvas=$('canvas'),ctx=canvas.getContext('2d')
 const saved=building.portal
 const zone=building.id?.startsWith('zone_')
 const exit=building.exitPoint||saved?.exit
 if(zone){
  $('p').textContent='Walk into the zone to travel automatically. On a two-way link, leave the arrival marker and walk back onto it to return.'
  $('p').insertAdjacentHTML('afterend',`<div class="mbPair">
   <label>Direction<select id="zoneDirection"><option value="both">Two-way</option><option value="out">One-way</option></select></label>
   <label>Transition<select id="zoneFade"><option value="0">Instant</option><option value="250">Fade · 0.25 s</option><option value="500">Fade · 0.5 s</option><option value="1000">Fade · 1 s</option></select></label>
  </div>`)
  $('#zoneDirection').value=saved?.twoWay===false?'out':'both'
  $('#zoneFade').value=String(saved?.fade??500)
  if(exit){
   $('p').textContent='Choose a published destination and click its map to set the arrival point. Keep automatic exits off arrival tiles.'
   $('#zoneDirection').parentElement.hidden=true
   $('#zoneDirection').value='out'
   $('p').insertAdjacentHTML('afterend',`<label>Exit name<input id="exitName" maxlength="60"></label>
    <div class="mbPair"><label>Activation<select id="exitMode"><option value="manual">Press E or tap</option><option value="auto">Automatic</option></select></label>
    <label>Exit marker<select id="exitMarker"><option value="yes">Visible</option><option value="no">Hidden</option></select></label></div>`)
   $('#exitName').value=saved?.exit?.label||'Main exit'
   $('#exitMode').value=saved?.exit?.activation||'manual'
   $('#exitMarker').value=saved?.exit?.visible===false?'no':'yes'
   link.textContent='Save exit'
  }
 }
 let layout,arrival,background,request=0,revision
 $('#portalTitle').textContent=building.name+' · Portal editor'
 $('#cancelPortal').onclick=()=>modal.close()
 $('#unlink').hidden=!saved
 $('#unlink').onclick=()=>{apply(null);modal.close()}
 modal.onclose=()=>{request++;modal.remove()}
 modal.oncancel=e=>e.stopPropagation()
 modal.onkeydown=e=>e.stopPropagation()
 function draw(){
  ctx.drawImage(background,0,0)
  const {x,y}=arrival
  ctx.beginPath();ctx.arc(x*16,y*16,Math.max(6,canvas.width/90),0,2*Math.PI)
  ctx.fillStyle='#1563df';ctx.fill();ctx.lineWidth=Math.max(2,canvas.width/300);ctx.strokeStyle='white';ctx.stroke()
  $('#arrivalText').textContent='Arrival · '+x+', '+y+' tiles'
  const issue=arrivalIssue(layout,arrival)
  status.textContent=issue||(exit?'Click the map to set the arrival point.':'Click the map to move the blue arrival and return point.')
  link.disabled=!!issue
 }
 function loading(){
  layout=null;canvas.hidden=true;link.disabled=true;$('#useStart').disabled=true
  status.textContent='Loading published maps…';$('#arrivalText').textContent=''
  return ++request
 }
 async function select(value){
  const round=loading()
  try{
   const id=map.value,follow=value==='latest'
   const v=follow?choices.find(m=>m.id===id).published:Number(value)
   const rec=await rpc('version',{id,version:v})
   if(round!==request)return
   revision=v
   version.replaceChildren(new Option('Latest published · v'+rec.published,'latest'),...rec.versions.map(n=>new Option('Pin version '+n,n)))
   version.value=String(value);version.disabled=false
   layout=rec.layout
   arrival=saved?.id===id?saved.arrival:spawnPoint(layout)
   canvas.width=layout.width*16;canvas.height=layout.height*16;canvas.hidden=false
   background=campusCanvas(layout,()=>{if(round===request)draw()})
   $('#useStart').disabled=false
   draw()
  }catch(e){if(round===request)status.textContent=e.message}
 }
 canvas.onclick=e=>{
  if(!layout)return
  const r=canvas.getBoundingClientRect()
  arrival={x:Math.floor((e.clientX-r.left)*layout.width/r.width)+.5,y:Math.floor((e.clientY-r.top)*layout.height/r.height)+.5}
  draw()
 }
 $('#useStart').onclick=()=>{arrival=spawnPoint(layout);draw()}
 link.onclick=()=>{
  if(!layout||arrivalIssue(layout,arrival))return
  if(building.interior&&!confirm('Replace this embedded interior with the map link? Undo restores the interior.'))return
  if(exit&&!$('#exitName').value.trim()){status.textContent='Enter an exit name.';return}
  apply({id:map.value,revision,pinned:version.value!=='latest',arrival,name:layout.name,...(zone?{
   twoWay:$('#zoneDirection').value==='both',fade:Number($('#zoneFade').value),...(exit?{exit:{label:$('#exitName').value.trim(),activation:$('#exitMode').value,visible:$('#exitMarker').value==='yes'}}:{})
  }:{})})
  modal.close()
 }
 modal.showModal()
 loading();version.disabled=true
 let choices
 rpc('list',{}).then(({maps})=>{
  choices=maps.filter(m=>m.published&&m.id!==source)
  if(!choices.length){status.textContent='Publish a different map first. Open the destination in Map builder and choose Publish map.';return}
  map.replaceChildren(...choices.map(m=>new Option(m.name,m.id)))
  if(saved&&choices.some(m=>m.id===saved.id))map.value=saved.id
  map.onchange=()=>{version.disabled=true;select('latest')}
  version.onchange=()=>select(version.value)
  select(saved?.id===map.value&&saved.pinned?saved.revision:'latest')
 }).catch(e=>status.textContent=e.message)
}
