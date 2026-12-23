import {rectangle,atZone,crossing,manualExit} from './zone-portals.js'
import {garden,office} from './items.js'
import {walkFrame} from './walks.js'
import {catalog,equipmentArt,inspectMachine} from './equipment.js'
import {equipmentPanel} from './equipment-panel.js'
import {drawEntities} from './map.js'
import {cameraPanel,cameraSize,offset} from './camera.js'
import {portalEditor} from './portal-editor.js'
import {fixtures,floorPlan} from './interiors.js'
import {artwork,blankMap,builtins,metric,paintTiles,renderTerrain,resizeMap,surfaces} from './terrain.js'
import './map-builder.css'
import {templates,buildingIssue,spawnPoint,passable,entrance,closeToBuilding,itemBounds} from './buildings.js'
import {editMap} from './map-editor.js'

const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
const snapshot=d=>({...d,zonePortals:[...d.zonePortals||[]],machines:(d.machines||[]).map(m=>({...m})),buildings:(d.buildings||[]).map(b=>({...b})),props:d.props.map(p=>({...p})),assets:[...d.assets]})
const footprint=d=>metric(d.width*d.meters)+' × '+metric(d.height*d.meters)

export function openBuilder(root,rpc){
 const el=document.createElement('dialog')
 el.id='builder'
 el.innerHTML=`
 <div class="mbBar"><strong>Map builder</strong><select aria-label="Saved maps" id="library"></select>
 <button data-act="new">New map</button><button data-act="copy">Save a copy</button>
 <span id="draftState"></span><button data-act="save">Save draft</button><button class="gold" data-act="publish">Publish map</button><button data-act="close">Close builder</button></div>
 <div class="mbWork">
 <div class="mbPanel"><div class="outdoor"><h3>Buildings</h3>
 <select id="template" aria-label="Building template"><option>Office</option><option>Factory</option><option>Warehouse</option></select>
 <button data-tool="building">+ Place building</button><button data-tool="zone">+ Zone portal</button><button data-tool="exit">+ Exit point</button></div><button data-tool="spawn">Set player start</button>
 <label class="mbCheck"><input id="collisions" type="checkbox"> Show collision</label>
 <h3>Library</h3>
 <button class="outdoor" data-act="common">People &amp; signs</button>
 <button data-picker="surfaces">Terrain</button><button data-picker="tools">Tools</button><button data-picker="props">Items</button><button data-picker="equipment">Equipment</button>
 <label id="findStation">Find equipment<select id="stationList"></select></label>
 <b id="activeBrush"></b>
 <label>Brush size<select id="brush"><option value="1">1 tile</option><option value="3">3 × 3 tiles</option><option value="5">5 × 5 tiles</option></select></label>
 
 <button data-act="upload">+ Import PNG</button><input hidden id="png" type="file" accept="image/png">
 <p>Use Move to select a placed item. Edit size, rotation and walk-through in Item properties. Floor fixtures are painted tiles.</p></div>
 <div class="mbCenter">
 <div class="mbTools"><button data-act="undo">Undo</button><button data-act="redo">Redo</button>
 <button class="indoor" data-act="apply">Apply interior</button><button class="indoor" data-act="cancel">Cancel interior</button>
 <button data-act="walk" class="gold">Walk preview</button></div>
 <div class="mbStage"><canvas aria-label="Editable terrain" tabindex="0"></canvas></div>
 <div class="mbTools"><button data-act="out" aria-label="Zoom out">−</button><span id="zoom"></span><button data-act="in" aria-label="Zoom in">+</button><button data-act="fit">Fit</button>
 <label><input type="checkbox" id="grid" checked> Grid</label><label><input type="checkbox" id="snap" checked> Snap to grid</label><span id="coords"></span></div>
 </div>
 <div class="mbPanel">
 <div id="itemPanel" hidden><h3>Item properties</h3><b id="itemName"></b>
 <button data-act="turnItem">Rotate item 90°</button>
 <label>Item size (%)<input type="number" id="itemScale" min="25" max="400" step="1"></label>
 <label class="mbCheck"><input type="checkbox" id="through"> Allow walk-through</label>
 <button data-act="resetItem">Reset item</button></div>
 <div id="machinePanel" hidden></div><div id="buildingPanel" hidden>
 <h3>Building properties</h3><button data-act="portal">Portal editor</button><p id="linkedMap"></p><button class="gold" data-act="interior">Edit interior</button><button data-act="hr">Use HR floor plan</button><button data-act="clearRoom">Remove interior</button><label>Building name<input id="buildingName" maxlength="50"></label>
 <div class="mbPair"><label>Width in tiles<input type="number" id="bw" min="3" max="254" required></label><label>Depth in tiles<input type="number" id="bh" min="3" max="254" required></label></div>
 <label>Entrance side<select id="doorSide"><option>south</option><option>west</option><option>north</option><option>east</option></select></label>
 <div class="mbPair"><label>Roof<input id="roof" type="color"></label><label>Walls<input id="wall" type="color"></label></div>
 <b id="buildingSize"></b><button data-act="rotate">Rotate 90°</button><button data-act="duplicate">Duplicate</button><button data-act="delete">Delete building</button></div>
 <div id="cameraPanel"></div><h3>Layout</h3><label>Map name<input id="mapName" maxlength="80"></label>
 <label class="outdoor">Building names<select id="buildingNames"><option value="door">Reveal at entrance</option><option value="approach">Reveal on approach</option><option value="always">Always show</option><option value="hidden">Keep hidden</option></select></label>
 <div class="mbPair"><label>Columns<input type="number" id="cols" min="8" max="256" required></label><label>Rows<input type="number" id="rows" min="8" max="256" required></label></div>
 <label>Meters per tile<input id="meters" type="number" min="0.1" max="20" step="0.01" required></label>
 <button data-act="resize">Apply dimensions</button>
 <div class="mbStats"><b id="dimensions"></b><p id="stats"></p></div>
 <div class="outdoor"><h3>Published versions</h3><select id="versions" aria-label="Published version"></select>
 <button data-act="restore">Load as draft</button>
 <button data-act="deleteVersion" disabled>Delete version</button>
 <p>Choose an older version to delete it. The latest publication and linked versions are protected.</p>
 <p>Publishing stores a snapshot. The current game campus stays unchanged.</p></div></div></div>
 <dialog id="picker" aria-labelledby="pickerTitle"><div class="mbTools"><strong id="pickerTitle"></strong><button data-act="dismiss">Close library</button></div>
 <div id="itemFilter" hidden><input type="search" aria-label="Search items" placeholder="Search items"><select aria-label="Item category"><option value="">All categories</option></select></div>
 <div id="surfaces"></div><div id="tools"><button data-tool="brush">Paint</button><button data-tool="rectangle">Rectangle</button><button data-tool="move">Move</button><button data-tool="remove">Remove prop</button><button data-tool="pan">Pan</button></div><div id="props"></div><div id="equipment"></div></dialog>
 <div role="status" class="mbStatus"></div>`
 root.append(el)
 const $=s=>el.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d'),art=artwork()
 const btn=a=>$('[data-act="'+a+'"]')
 let d=blankMap(),record={},maps=[],dirty=false,pending=false,tool='brush',tile='g',prop='tree',selected=null,drag=null,cursor=null
 let size=16,left=0,top=0,preview=null,frame,last,space=false
 let outside=null,undo=[],redo=[]
 const picker=$('#picker')
 const search=$('#itemFilter input'),category=$('#itemFilter select')
 function filterItems(){
  const query=search.value.trim().toLowerCase()
  let count=0
  for(const group of $('#props').children){
   let matches=0
   for(const item of group.querySelectorAll('button')){
    item.hidden=!!(category.value&&category.value!==group.dataset.group)||!item.textContent.toLowerCase().includes(query)
    if(!item.hidden)matches++
   }
   group.hidden=!matches
   count+=matches
  }
  $('#props').classList.toggle('noItems',!count)
 }
 search.oninput=category.onchange=filterItems
 const held=new Set()
 const say=text=>$('.mbStatus').textContent=text
 const discard=()=>!dirty||confirm('Discard unsaved map changes?')
 function draw(){
  renderTerrain(ctx,preview?.layout||d,art,{size,left,top,grid:$('#grid').checked,selected,cursor,preview,editing:!preview,collision:$('#collisions').checked})
  const level=preview?.layout||d
  const actors=[...level.characters||[],...level.signs||[]]
  if(actors?.length){
   ctx.save();ctx.translate(left,top);ctx.scale(size/16,size/16)
   drawEntities(ctx,preview?actors.map(a=>walkFrame(a,performance.now()-preview.begin)):actors);ctx.restore()
  }
  if(preview){
   if(preview.exit){
    ctx.fillStyle='#154039';ctx.fillRect(left+preview.exit.x*size-21,top+preview.exit.y*size-10,42,20)
    ctx.fillStyle='#ffde80';ctx.font='bold 12px monospace';ctx.textAlign='center'
    ctx.fillText('EXIT',left+preview.exit.x*size,top+preview.exit.y*size+4)
   }
   const a=left+preview.x*size,b=top+preview.y*size
   ctx.save();ctx.translate(a,b);ctx.scale(size/16,size/16)
   ctx.fillStyle='#193130';ctx.fillRect(-5,-10,10,15)
   ctx.fillStyle='#ffcb8c';ctx.fillRect(-4,-7,8,5)
   ctx.fillStyle='#3276dd';ctx.fillRect(-5,-10,10,3);ctx.fillRect(-4,-2,8,5)
   ctx.fillStyle='#fff';ctx.fillRect(-2,-2,4,2);ctx.restore()
  }
  $('#zoom').textContent=Math.round(size/16*100)+'%'
 }
 function center(){
  left=(canvas.width-d.width*size)/2;top=(canvas.height-d.height*size)/2;draw()
 }
 function fit(){
  size=Math.max(1,Math.min(64,(canvas.width-24)/d.width,(canvas.height-24)/d.height))
  center()
 }
 function zoom(factor,x=canvas.width/2,y=canvas.height/2){
  const next=clamp(size*factor,1,100)
  left=x-(x-left)*next/size;top=y-(y-top)*next/size;size=next;draw()
 }
 let station
 const showMachine=equipmentPanel($('#machinePanel'),patch=>{
  if(!selected?.machine)return
  const old=snapshot(d)
  Object.assign(selected,patch);acceptMachine(old)
 })
 function acceptMachine(old){
  const issue=buildingIssue(d)
  if(issue){
   const id=selected.id
   d=old;selected=d.machines.find(m=>m.id===id)
   update();say(issue);return
  }
  tool='move';cursor=null;commit(old)
  say('Drag to move. Edit station details on the right. Use E nearby in game to inspect.')
 }
 btn('turnMachine').onclick=()=>{
  const old=snapshot(d),{w,h,turn}=selected
  Object.assign(selected,{w:h,h:w,turn:(turn+1)%4})
  acceptMachine(old)
 }
 btn('copyMachine').onclick=()=>{station={...selected};mode('machine')}
 function removeMachine(){
  const old=snapshot(d)
  d.machines.splice(d.machines.indexOf(selected),1)
  selected=null;commit(old)
 }
 btn('removeMachine').onclick=removeMachine
 $('#stationList').onchange=e=>{
  const m=d.machines?.find(item=>item.id===e.target.value)
  if(!m)return
  mode('move');selected=m
  size=Math.max(size,24)
  left=canvas.width/2-(m.x+m.w/2)*size
  top=canvas.height/2-(m.y+m.h/2)*size
  $('#machinePanel').parentElement.scrollTop=0
  update()
 }
 function update(){
  const stations=d.machines||[]
  $('#findStation').hidden=!stations.length
  $('#stationList').replaceChildren(new Option('Select station…',''),...stations.map(m=>new Option(m.code+' · '+catalog[m.machine][0],m.id)))
  $('#stationList').value=selected?.machine?selected.id:''
  showMachine(selected,d.meters)
  const item=d.props.includes(selected)
  $('#itemPanel').hidden=!item
  if(item){
   $('#itemName').textContent=(builtins[selected.type]||d.assets.find(a=>a.id===selected.type)?.name)+' · '+(selected.turn||0)*90+'°'
   $('#itemScale').value=selected.scale??100
   $('#through').checked=!selected.solid
  }
  const b=selected?.kind&&selected
  $('#buildingPanel').hidden=!b
  $('#activeBrush').textContent=tool==='machine'?catalog[station.machine][0]:tool==='place'?(builtins[prop]||d.assets.find(a=>a.id===prop)?.name):['brush','rectangle'].includes(tool)?tool+' · '+(surfaces[tile]||fixtures[tile]):tool
  btn('clearRoom').hidden=!b?.interior

  if(b){
   $('#linkedMap').textContent=b.portal?'↔ '+b.portal.name+(b.portal.pinned?' · Pinned v':' · Latest v')+b.portal.revision:''
   $('#linkedMap').hidden=!b.portal
   $('#buildingName').value=b.name;$('#bw').value=b.w;$('#bh').value=b.h
   $('#doorSide').value=b.side;$('#roof').value=b.roof;$('#wall').value=b.wall
   $('#buildingSize').textContent=metric(b.w*d.meters)+' × '+metric(b.h*d.meters)
  }
  $('#draftState').textContent=dirty?'Unsaved changes':record.id?'Draft '+record.revision+(record.published===record.revision?' · Published':''):'New layout'
  $('#dimensions').textContent=footprint(d)
  $('#stats').textContent=d.width+' × '+d.height+' tiles · '+(d.buildings?.length||0)+' buildings · '+d.props.length+' props · '+(d.machines?.length||0)+' stations'
  btn('undo').disabled=!undo.length;btn('redo').disabled=!redo.length
  btn('restore').disabled=!record.versions?.length
  for(const b of el.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',b.dataset.tool===tool)
  for(const b of el.querySelectorAll('[data-surface]'))b.setAttribute('aria-pressed',['brush','rectangle'].includes(tool)&&b.dataset.surface===tile)
  for(const b of el.querySelectorAll('[data-prop]'))b.setAttribute('aria-pressed',tool==='place'&&b.dataset.prop===prop)
  canvas.style.cursor=tool==='pan'?'grab':tool==='move'?'move':'crosshair'
  draw()
 }
 const setCamera=cameraPanel($('#cameraPanel'),settings=>{
  const old=snapshot(d);d.camera=settings;commit(old)
 })
 function fields(){
  setCamera(d.camera)
  $('#buildingNames').value=d.buildingNames||'door'
  $('#mapName').value=d.name;$('#cols').value=d.width;$('#rows').value=d.height;$('#meters').value=d.meters
 }
 $('#buildingNames').onchange=e=>{
  const old=snapshot(d)
  if(e.target.value==='door')delete d.buildingNames
  else d.buildingNames=e.target.value
  commit(old)
 }
 function commit(old){
  undo.push(old);if(undo.length>60)undo.shift()
  redo.length=0;dirty=true;update()
 }
 btn('common').onclick=()=>{
  if(dimensionsChanged())return say('Apply dimensions first.')
  editMap(root,{},null,null,rpc,{layout:d,apply:layout=>{
   const old=snapshot(d)
   d=layout;selected=null;commit(old)
   say('People and signs applied. Publish the map to share them across modules.')
  }})
 }
 function changeItem(values){
  if(!d.props.includes(selected))return
  const old=snapshot(d),img=art[selected.type]
  Object.assign(selected,{width:img.width,height:img.height},values)
  const issue=selected.solid&&buildingIssue(d)
  if(issue){
   Object.assign(selected,{solid:false,turn:0,scale:100},old.props[d.props.indexOf(selected)])
   update();return say(issue)
  }
  commit(old)
  say(selected.solid?'Blocks movement. Use Show collision to see the footprint.':'Players can walk through this item.')
 }
 btn('turnItem').onclick=()=>changeItem({turn:((selected.turn||0)+1)%4})
 btn('resetItem').onclick=()=>changeItem({turn:0,scale:100,solid:false})
 $('#itemScale').onchange=e=>changeItem({scale:clamp(Math.round(Number(e.target.value)||100),25,400)})
 $('#through').onchange=e=>changeItem({solid:!e.target.checked})
 function history(source,dest){
  if(!source.length||drag||preview)return
  dest.push(snapshot(d));d={...source.pop(),name:d.name};selected=null;dirty=true;fields();palette();update()
 }
 function mode(next){
  tool=next;selected=null;cursor=null
  say(({exit:'Click a tile or drag to mark an exit. Click an existing exit to edit or remove it.',zone:'Drag across a path to add a portal. Click an existing zone to edit or unlink it.',machine:'Click to place equipment on the tile grid. Choose Move to edit a station.',building:'Click to place the building. Leave one tile clear on all sides.',spawn:'Choose open ground for the blue player start marker.',brush:'Drag to paint. Scroll to zoom. Hold Space and drag to pan.',rectangle:'Drag across the tiles to fill a rectangle.',move:'Drag a building or prop to move it. Select a building to edit its properties.',remove:'Select a prop to remove it. Undo restores it.',pan:'Drag to pan. Choose Fit to center the entire map.',place:'Click on the map to place a prop.'})[tool])
  update()
 }
 for(const b of el.querySelectorAll('[data-picker]'))b.setAttribute('aria-label',b.textContent)
 for(const b of el.querySelectorAll('[data-picker]'))b.onclick=()=>{
  $('#pickerTitle').textContent=b.textContent
  $('#itemFilter').hidden=b.dataset.picker!=='props'
  if(b.dataset.picker==='props'){
   search.value=category.value=''
   filterItems()
   picker.scrollTop=0
  }
  for(const id of ['surfaces','tools','props','equipment'])$('#'+id).hidden=b.dataset.picker!==id
  picker.showModal()
 }
 btn('dismiss').onclick=()=>picker.close()
 picker.oncancel=e=>e.stopPropagation()
 picker.onclick=e=>{if(e.target.closest('button'))picker.close()}
 function palette(){
  $('#props').replaceChildren()
  function swatch(parent,id,name,img,fn){
   const b=document.createElement('button')
   const icon=document.createElement('canvas')
   icon.width=32;icon.height=32
   const c=icon.getContext('2d');c.imageSmoothingEnabled=false
   const s=32/Math.max(img.width,img.height)
   c.drawImage(img,(32-img.width*s)/2,(32-img.height*s)/2,img.width*s,img.height*s)
   b.append(icon,document.createTextNode(name));b.onclick=fn
   const container=typeof parent==='string'?$(parent):parent
   container.append(b)
   return b
  }
  if(!$('#equipment').children.length)for(const [key,[name,,w,h]] of Object.entries(catalog)){
   swatch('#equipment',key,name,equipmentArt(key),()=>{
    station={machine:key,w,h,turn:0,status:'Idle',operation:'',line:'',model:'',notes:'',cycle:0,staff:0}
    mode('machine')
   })
  }
  if(!$('#surfaces').children.length)for(const [id,name] of Object.entries(surfaces)){
   swatch('#surfaces',id,name,art[id+'0'],()=>{tile=id;mode(tool==='rectangle'?tool:'brush')}).dataset.surface=id
  }
  category.length=1
  for(const [name,entries] of [
   ['Gardening',Object.entries(garden)],['Office furniture',Object.entries(office)],
   ['Outdoor basics',Object.entries(builtins).filter(([id])=>!garden[id]&&!office[id])],
   ['Floor fixtures',Object.entries(fixtures)],['Imported',d.assets.map(a=>[a.id,a.name])]
  ]){
   if(!entries.length)continue
   category.add(new Option(name,name))
   const group=document.createElement('div')
   group.dataset.group=name
   const heading=document.createElement('h3')
   heading.textContent=name+' · '+entries.length
   group.append(heading);$('#props').append(group)
   for(const [id,label] of entries){
    if(fixtures[id])swatch(group,id,label,art[id+'0'],()=>{tile=id;mode(tool==='rectangle'?tool:'brush')}).dataset.surface=id
    else swatch(group,id,label,art[id],()=>{prop=id;mode('place')}).dataset.prop=id
   }
  }
  if(!builtins[prop]&&!d.assets.some(a=>a.id===prop)){prop='tree';tool='brush'}
 }
 function versionControls(){
  const version=Number($('#versions').value)
  btn('deleteVersion').disabled=!version||version>=record.published
 }
 $('#versions').onchange=versionControls
 btn('deleteVersion').onclick=()=>{
  const version=Number($('#versions').value)
  if(!version||version>=record.published)return
  const name=maps.find(m=>m.id===record.id)?.name||d.name
  if(!confirm('Permanently delete version '+version+' of “'+name+'”? This cannot be undone. Your draft stays unchanged.'))return
  execute(async()=>{
   const result=await rpc('delete_version',{id:record.id,revision:record.revision,version})
   record.versions=result.versions
   library()
   say('Deleted version '+version+' of '+name+'.')
  })
 }
 function library(){
  const picker=$('#library')
  picker.replaceChildren(new Option(record.id?'Reload saved draft':'Open a saved map…',''))
  for(const m of maps)picker.add(new Option(m.name+' · v'+m.revision,m.id))
  picker.value=record.id||''
  $('#versions').replaceChildren(...(record.versions||[]).map(v=>new Option('Version '+v+(v===record.published?' · Latest':''),v)))
  versionControls()
 }
 async function load(rec,restoring=false){
  const layout=rec.layout
  for(const a of [layout,...(layout.buildings||[]).map(b=>b.interior).filter(Boolean)].flatMap(f=>f.assets)){
   const img=new Image();img.src=a.src;await img.decode();art[a.id]=img
  }
  d=layout;record=rec;dirty=restoring;undo.length=redo.length=0
  fields();library();palette();mode('brush');fit()
  if(restoring)say('Older version loaded. Save draft to keep this change.')
 }
 async function execute(fn){
  if(pending||preview)return
  pending=true;el.inert=true
  try{await fn()}catch(err){say(err.message);library()}
  finally{pending=false;el.inert=false}
 }
 function save(copy=false){
  const issue=buildingIssue(d)
  if(issue)throw Error(issue)
  if(!d.name.trim())throw Error('Enter a map name.')
  if(dimensionsChanged())throw Error('Apply the layout dimensions first.')
  const layout={...d,name:d.name.trim()}
  if(copy)layout.name=layout.name.slice(0,73)+' copy'
  if(new Blob([JSON.stringify(layout)]).size>740000)throw Error('Map too large. Undo an import or use smaller PNGs.')
  say('Saving draft…')
  return rpc('save',{id:copy?null:record.id,revision:record.revision,layout}).then(rec=>{
   record=rec;d.name=rec.layout.name;dirty=false
   maps=[{id:rec.id,name:d.name,revision:rec.revision},...maps.filter(m=>m.id!==rec.id)]
   fields();library();update();say('Draft saved · Revision '+rec.revision)
  })
 }
 const dimensionsChanged=()=>Number($('#cols').value)!==d.width||Number($('#rows').value)!==d.height||Number($('#meters').value)!==d.meters
 btn('new').onclick=()=>{if(discard())execute(()=>load({layout:blankMap()}))}
 $('#library').onchange=event=>{
  const id=event.target.value||record.id
  if(!id||!discard())return library()
  execute(async()=>load(await rpc('open',{id})))
 }
 btn('save').onclick=()=>execute(()=>save())
 btn('copy').onclick=()=>execute(()=>save(true))
 btn('publish').onclick=()=>{
  if(!confirm('Publish this map? Linked portals and assigned modules will update automatically unless pinned.'))return
  execute(async()=>{
   if(dirty||!record.id||dimensionsChanged())await save()
   record=await rpc('publish',{id:record.id,revision:record.revision})
   library();update();say('Published map version '+record.revision)
  })
 }
 btn('restore').onclick=()=>{
  if(discard())execute(async()=>load(await rpc('version',{id:record.id,version:Number($('#versions').value)}),true))
 }
 $('#mapName').oninput=e=>{d.name=e.target.value;dirty=true;update()}
 for(const id of ['cols','rows','meters'])$('#'+id).oninput=()=>{dirty=true;update()}
 btn('resize').onclick=()=>{
  for(const id of ['cols','rows','meters'])if(!$('#'+id).reportValidity())return
  const w=Number($('#cols').value),h=Number($('#rows').value)
  if((w<d.width||h<d.height)&&!confirm('Crop tiles and props beyond the new right and bottom edges?'))return
  const old=snapshot(d)
  resizeMap(d,w,h);d.meters=Number($('#meters').value)
  const issue=buildingIssue(d)
  if(issue){d=old;selected=null;fields();update();return say(issue)}
  selected=null;commit(old);fit();say('Layout resized · '+footprint(d))
 }
 btn('upload').onclick=()=>$('#png').click()
 $('#png').onchange=()=>execute(async()=>{
  const file=$('#png').files[0];$('#png').value=''
  if(!file)return
  if(d.assets.length>=16)throw Error('Each map supports 16 imported sprites.')
  if(file.size>4000000||file.type!=='image/png')throw Error('Choose a PNG up to 4 MB.')
  const header=new DataView(await file.slice(0,24).arrayBuffer())
  if(header.byteLength<24||header.getUint32(0)!==0x89504e47||header.getUint32(16)>4096||header.getUint32(20)>4096)throw Error('Choose a valid PNG up to 4096 pixels per side.')
  const image=await createImageBitmap(file)
  const icon=document.createElement('canvas'),ratio=Math.min(1,64/Math.max(image.width,image.height))
  icon.width=Math.max(1,Math.round(image.width*ratio));icon.height=Math.max(1,Math.round(image.height*ratio))
  const c=icon.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage(image,0,0,icon.width,icon.height);image.close()
  const old=snapshot(d)
  prop='png_'+crypto.randomUUID();art[prop]=icon
  d.assets.push({id:prop,name:file.name.slice(0,80),src:icon.toDataURL('image/png')})
  palette();commit(old);mode('place')
 })
 function point(e){
  const rect=canvas.getBoundingClientRect()
  return {x:(e.clientX-rect.left-left)/size,y:(e.clientY-rect.top-top)/size}
 }
 function bounded(p){
  return {x:clamp(p.x,0,d.width-.001),y:clamp(p.y,0,d.height-.001)}
 }
 function position(p){
  const round=v=>$('#snap').checked?Math.floor(v)+.5:Math.floor(v*100)/100
  return {x:round(p.x),y:round(p.y)}
 }
 function hit(p){
  return d.machines?.find(m=>p.x>=m.x&&p.x<m.x+m.w&&p.y>=m.y&&p.y<m.y+m.h)||(d.buildings||[]).find(b=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h)||[...d.props].reverse().find(o=>{
   const img=art[o.type];if(!img)return false
   const b=itemBounds(o,img)
   return p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h
  })
 }
 const round=v=>$('#snap').checked?Math.round(v):Math.round(v*4)/4
 function acceptBuilding(old){
  const issue=buildingIssue(d)
  if(issue){
   const id=selected?.id
   d=old;selected=d.buildings.find(b=>b.id===id)
   update();say(issue);return
  }
  tool='move';cursor=null;commit(old)
  say('Drag to move. Change dimensions, colors and entrance in Building properties.')
 }
 for(const [id,key] of Object.entries({buildingName:'name',bw:'w',bh:'h',doorSide:'side',roof:'roof',wall:'wall'})){
  const field=$('#'+id)
  field.onchange=()=>{
   if(!selected?.kind)return
   if(!field.reportValidity()){update();return}
   const old=snapshot(d)
   selected[key]=field.type==='number'?Number(field.value):field.value.trim()
   acceptBuilding(old)
  }
 }
 btn('delete').onclick=()=>{
  const old=snapshot(d);d.buildings.splice(d.buildings.indexOf(selected),1);selected=null;commit(old)
 }
 btn('rotate').onclick=()=>{
  const old=snapshot(d),{x,y,w,h,side}=selected
  Object.assign(selected,{x:x+(w-h)/2,y:y+(h-w)/2,w:h,h:w,
   side:{north:'east',east:'south',south:'west',west:'north'}[side]})
  acceptBuilding(old)
 }
 btn('portal').onclick=()=>portalEditor(el,rpc,record.id,selected,portal=>{
  const old=snapshot(d)
  if(portal){delete selected.interior;selected.portal=portal}
  else delete selected.portal
  commit(old)
  say(portal?'Linked to '+portal.name+'. Save and publish this map to use the portal.':'Link removed from the draft.')
 })
 function editRoom(hr){
  if(selected?.portal&&!confirm('Applying an interior will replace the current portal. Continue?'))return
  if(!selected?.kind||dimensionsChanged())return say('Apply dimensions before editing an interior.')
  if(hr&&selected.interior&&!confirm('Replace this interior with the HR floor plan?'))return
  outside={d,selected,undo,redo,dirty,size,left,top}
  d=selected.interior&&!hr?snapshot(selected.interior):floorPlan(hr,d.meters)
  undo=[];redo=[];dirty=false;tile='f';duplicate=null
  el.classList.add('roomEdit')
  $('[data-tool=spawn]').textContent='Set entrance / exit'
  fields();palette();mode('brush');fit()
  say('Inside '+outside.selected.name+' · The blue marker connects to the campus. Apply interior, then save the draft.')
 }
 function leaveRoom(apply){
  if(!outside)return
  if(apply){
   if(dimensionsChanged())return say('Apply dimensions before leaving.')
   if(!d.name.trim())return say('Enter an interior name.')
   const issue=buildingIssue(d)
   if(issue)return say(issue)
  }else if(!discard())return
  const room=d
  delete room.buildings
  ;({d,selected,undo,redo,dirty,size,left,top}=outside)
  outside=null;tile='g';tool='move';cursor=null
  el.classList.remove('roomEdit')
  $('[data-tool=spawn]').textContent='Set player start'
  fields();palette()
  if(apply){const old=snapshot(d);delete selected.portal;selected.interior=room;commit(old)}
  else update()
  say(apply?'Interior applied. Save the campus draft to keep it.':'Interior changes discarded.')
 }
 btn('interior').onclick=()=>editRoom(false)
 btn('hr').onclick=()=>editRoom(true)
 btn('clearRoom').onclick=()=>{
  if(!confirm('Remove this interior from the draft?'))return
  const old=snapshot(d);delete selected.interior;commit(old)
 }
 btn('apply').onclick=()=>leaveRoom(true)
 btn('cancel').onclick=()=>leaveRoom(false)
 let duplicate
 btn('duplicate').onclick=()=>{duplicate={...selected};mode('building')}
 $('#template').onchange=()=>{duplicate=null;mode('building')}
 $('#collisions').onchange=draw
 function editZone(z){
  const exitPoint=!!z.portal?.exit||!z.portal&&tool==='exit'
  portalEditor(el,rpc,record.id,{...z,exitPoint,name:exitPoint?'Exit point':'Zone portal'},portal=>{
   const old=snapshot(d)
   d.zonePortals=(d.zonePortals||[]).filter(o=>o.id!==z.id)
   if(portal)d.zonePortals.push({...z,portal})
   const issue=buildingIssue(d)
   if(issue){d=old;update();return say(issue)}
   commit(old)
   say(portal?(exitPoint?'Exit linked to ':'Zone linked to ')+portal.name+'. Test it in Walk preview.':'Zone removed.')
  })
 }
 canvas.onpointerdown=e=>{
  if(preview||drag||e.button>1)return
  const p=point(e),pan=space||tool==='pan'||e.button===1
  if(!pan&&(p.x<0||p.y<0||p.x>=d.width||p.y>=d.height))return
  canvas.focus();canvas.setPointerCapture(e.pointerId)
  if(pan){drag={pan:true,x:e.clientX-left,y:e.clientY-top};return}
  const old=snapshot(d)
  if(tool==='zone'||tool==='exit'){
   const z=atZone(d,p.x,p.y)
   if(z)return editZone(z)
   drag={old,start:p,mode:'zone'};return
  }
  if(tool==='spawn'){
   const s=position(p)
   d.spawn={x:Math.round(s.x*4)/4,y:Math.round(s.y*4)/4}
   if(buildingIssue(d)){d=old;return say('Choose open ground away from buildings.')}
   commit(old);return
  }
  if(tool==='building'){
   const kind=$('#template').value,base=duplicate||{...templates[kind],kind,side:'south'}
   const list=d.buildings??=[]
   let i=1
   while(list.some(b=>b.name.toLowerCase()===(base.kind+' '+i).toLowerCase()))i++
   selected={...base,name:base.kind+' '+i,id:'map_'+crypto.randomUUID(),x:round(p.x-base.w/2),y:round(p.y-base.h/2)}
   list.push(selected);acceptBuilding(old)
   if(tool==='move'){duplicate=null;$('#buildingPanel').parentElement.scrollTop=0}
   return
  }
  if(tool==='machine'){
   const list=d.machines??=[],prefix=catalog[station.machine][1]
   let i=1,code
   do{code=prefix+'-'+String(i++).padStart(3,'0')}while(list.some(m=>m.code.toUpperCase()===code))
   selected={...station,id:'eq_'+crypto.randomUUID(),code,x:Math.floor(p.x),y:Math.floor(p.y)}
   list.push(selected);acceptMachine(old)
   $('#machinePanel').parentElement.scrollTop=0
   return
  }
  if(tool==='place'){
   if(d.props.length>=500)return say('Limit reached · 500 props per map.')
   selected={type:prop,...position(p)};d.props.push(selected);commit(old)
   $('#itemPanel').parentElement.scrollTop=0;return
  }
  if(tool==='remove'||tool==='move'){
   selected=hit(p)
   if(!selected)return update()
   if(d.props.includes(selected))$('#itemPanel').parentElement.scrollTop=0
   if(selected.machine&&tool==='remove')return removeMachine()
   if(selected.machine)$('#machinePanel').parentElement.scrollTop=0
   if(selected.kind&&tool==='remove'){update();return say('Use Delete building in the properties panel.')}
   if(tool==='remove'){d.props.splice(d.props.indexOf(selected),1);selected=null;commit(old);return}
  }
  drag={old,start:p,last:p,mode:tool,origin:selected?{x:selected.x,y:selected.y}:null}
  if(tool==='brush')paintTiles(d,p,p,tile,Number($('#brush').value))
  if(tool==='rectangle')paintTiles(d,p,p,tile,1,true)
  draw()
 }
 canvas.onpointermove=e=>{
  if(preview)return
  if(drag?.pan){left=e.clientX-drag.x;top=e.clientY-drag.y;draw();return}
  const p=bounded(point(e)),brush=Number($('#brush').value)
  $('#coords').textContent=metric(p.x*d.meters)+' / '+metric(p.y*d.meters)
  cursor=tool==='brush'?{x:Math.floor(p.x)-(brush-1)/2,y:Math.floor(p.y)-(brush-1)/2,w:brush,h:brush}:null
  if(drag?.mode==='zone')cursor=rectangle(drag.start,p)
  if(tool==='machine')cursor={x:Math.floor(p.x),y:Math.floor(p.y),w:station.w,h:station.h}
  if(tool==='building'){
   const {w,h}=duplicate||templates[$('#template').value]
   cursor={x:round(p.x-w/2),y:round(p.y-h/2),w,h}
  }
  if(drag){
   if(drag.mode==='move'){
    if(drag.origin){
     if(Math.hypot(p.x-drag.start.x,p.y-drag.start.y)>.08){
      const snap=selected.machine?Math.round:round
      const x=drag.origin.x+p.x-drag.start.x,y=drag.origin.y+p.y-drag.start.y
      if(d.props.includes(selected))Object.assign(selected,position(bounded({x,y})))
      else Object.assign(selected,{x:snap(x),y:snap(y)})
     }
    }else Object.assign(selected,position(p))
   }
   if(drag.mode==='brush')paintTiles(d,drag.last,p,tile,brush)
   if(drag.mode==='rectangle'){
    d.tiles=drag.old.tiles;paintTiles(d,drag.start,p,tile,1,true)
    const span=k=>Math.abs(Math.floor(p[k])-Math.floor(drag.start[k]))+1
    say('Rectangle · '+metric(span('x')*d.meters)+' × '+metric(span('y')*d.meters)+' · '+Number((span('x')*span('y')*d.meters*d.meters).toFixed(2))+' m²')
   }
   drag.last=p
  }
  draw()
 }
 canvas.onpointerup=e=>{
  if(!drag)return
  if(!drag.pan){
   canvas.onpointermove(e)
   if(drag.mode==='zone'){
    const z={...cursor,id:'zone_'+crypto.randomUUID()}
    cursor=drag=null;draw()
    const issue=buildingIssue({...d,zonePortals:[...d.zonePortals||[],tool==='exit'?{...z,portal:{exit:{activation:'manual'}}}:z]})
    return issue?say(issue):editZone(z)
   }
   if(drag.origin){
    if(selected.x===drag.origin.x&&selected.y===drag.origin.y)update()
    else if(d.props.includes(selected)){
     const issue=selected.solid&&buildingIssue(d)
     if(issue){d=drag.old;selected=null;update();say(issue)}
     else commit(drag.old)
    }
    else if(selected.machine)acceptMachine(drag.old)
    else acceptBuilding(drag.old)
   }else if((d.machines?.length||d.zonePortals?.length)&&['rectangle','brush'].includes(drag.mode)&&buildingIssue(d)){
    const issue=buildingIssue(d)
    d=drag.old;selected=null;update();say(issue)
   }else commit(drag.old)
  }
  drag=null
 }
 canvas.onpointercancel=()=>{if(drag?.old)d=drag.old;drag=null;selected=null;draw()}
 canvas.onpointerleave=()=>{cursor=null;draw()}
 canvas.onwheel=e=>{
  e.preventDefault()
  if(!preview&&!drag)zoom(e.deltaY<0?1.2:1/1.2,e.offsetX,e.offsetY)
 }
 for(const b of el.querySelectorAll('[data-tool]'))b.onclick=()=>{duplicate=null;mode(b.dataset.tool)}
 btn('undo').onclick=()=>history(undo,redo)
 btn('redo').onclick=()=>history(redo,undo)
 btn('in').onclick=()=>zoom(1.25)
 btn('out').onclick=()=>zoom(.8)
 btn('fit').onclick=fit
 $('#grid').onchange=draw
 async function previewTravel(zone){
  const player=preview
  if(player.loading)return
  held.clear()
  zone=zone||manualExit(player.layout,player.x,player.y)
  if(!zone&&player.back){
   Object.assign(player,player.trail.pop(),{back:false,door:null})
   return
  }
  const b=zone||player.door
  if(!b?.portal&&!b?.interior)return
  player.loading=true
  try{
   const p=b.portal
   const layout=p?(await rpc('version',{id:p.id,version:p.revision,resolveLinks:true})).layout:b.interior
   if(preview!==player)return
   for(const asset of layout.assets){
    if(art[asset.id])continue
    const img=new Image();img.src=asset.src;await img.decode();art[asset.id]=img
   }
   const {layout:parent,x,y,exit}=player
   player.trail.push({layout:parent,x,y,exit,entry:player.entry})
   const entry=p?.arrival||layout.spawn
   Object.assign(player,{layout,entry:zone?.portal,exit:zone&&!p.twoWay?null:entry,...entry,door:null})
  }catch(e){if(preview===player){togglePreview();say(e.message)}}
  finally{player.loading=false}
 }
 function walk(t){
  if(!preview)return
  if(preview.loading){frame=requestAnimationFrame(walk);return}
  const previous={x:preview.x,y:preview.y}
  const d=preview.layout
  const step=Math.min(50,t-last)*.006;last=t
  const down=(a,b)=>held.has(a)||held.has(b)
  const dx=down('d','arrowright')-down('a','arrowleft'),dy=down('s','arrowdown')-down('w','arrowup')
  const speed=step/Math.max(1,Math.hypot(dx,dy))
  const x=preview.x+dx*speed,y=preview.y+dy*speed
  if(passable(d,x,preview.y))preview.x=x
  if(passable(d,preview.x,y))preview.y=y
  const hit=crossing(d,preview.entry,previous,preview)
  if(hit){
   preview.back=hit==='return'
   previewTravel(preview.back?null:hit)
   frame=requestAnimationFrame(walk);return
  }
  const door=d.buildings?.find(b=>{const [a,c]=entrance(b);return Math.hypot(a-preview.x,c-preview.y)<.75})
  preview.door=door
  preview.back=!preview.entry&&preview.exit&&Math.hypot(preview.exit.x-preview.x,preview.exit.y-preview.y)<=.94
  const nearby=inspectMachine(d,preview.x*16,preview.y*16)
  if(d.buildingNames==='approach'){
   for(const b of d.buildings||[])if(closeToBuilding(b,preview.x,preview.y))preview.seen.add(b)
  }else if(!d.buildingNames&&door)preview.seen.add(door)
  const entranceText=d.buildingNames==='hidden'?'Entrance':'Entrance · '+door?.name
  const exitZone=manualExit(d,preview.x,preview.y)
  say(preview.loading?'Loading destination…':exitZone?exitZone.portal.exit.label+' [E]':preview.back?d.name+' · Return [E]':door?entranceText+(door.portal||door.interior?' · Enter [E]':''):nearby?nearby.name+' · '+nearby.message:preview.entry?d.name+(preview.entry.twoWay?' · Walk away and back to return':' · One-way'): 'Walk with WASD or arrow keys. Escape returns to editing.')
  size=cameraSize(canvas.width,canvas.height,d.width*16,d.height*16,d.camera)[0]/d.width
  left=offset(preview.x*size,canvas.width,d.width*size,left,d.camera)
  top=offset(preview.y*size,canvas.height,d.height*size,top,d.camera)
  $('#coords').textContent=metric(preview.x*d.meters)+' / '+metric(preview.y*d.meters)
  draw();frame=requestAnimationFrame(walk)
 }
 function togglePreview(){
  if(preview){
   cancelAnimationFrame(frame);({size,left,top}=preview);preview=null;held.clear()
   say('Back in the editor.');draw()
  }else{
   preview={begin:performance.now(),layout:d,trail:[],seen:new Set(),size,left,top,x:clamp((canvas.width/2-left)/size,.5,d.width-.5),y:clamp((canvas.height/2-top)/size,.5,d.height-.5)}
   if(buildingIssue(d)){preview=null;return say(buildingIssue(d))}
   Object.assign(preview,spawnPoint(d))
   size=Math.max(size,32);last=performance.now();frame=requestAnimationFrame(walk)
   say('Walk with WASD or arrow keys. Props are decorative. Escape returns to editing.')
  }
  for(const group of el.querySelectorAll('.mbPanel,.mbBar,.mbTools:last-child,.mbTools .indoor,button[data-act=undo],button[data-act=redo]'))group.inert=!!preview
  btn('walk').textContent=preview?'End preview':'Walk preview'
  canvas.focus()
 }
 btn('walk').onclick=togglePreview
 el.onkeydown=e=>{
  e.stopPropagation()
  if(picker.open||$('#portalEditor')?.open)return
  if(/INPUT|SELECT/.test(e.target.tagName))return
  const k=e.key.toLowerCase()
  if(preview){if(k==='escape')togglePreview();else if(k==='e'&&!e.repeat)previewTravel();else held.add(k);e.preventDefault();return}
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(k)){
   e.preventDefault();btn(k==='y'||e.shiftKey?'redo':'undo').click()
  }
  if(e.code==='Space'&&e.target===canvas){space=true;e.preventDefault()}
 }
 el.onkeyup=e=>{held.delete(e.key.toLowerCase());if(e.code==='Space')space=false}
 const blur=()=>{held.clear();space=false}
 window.addEventListener('blur',blur)
 const observer=new ResizeObserver(()=>{
  const r=canvas.parentElement.getBoundingClientRect()
  const w=Math.round(r.width),h=Math.round(r.height)
  if(w===canvas.width&&h===canvas.height)return
  canvas.width=w;canvas.height=h;fit()
 })
 observer.observe(canvas.parentElement)
 btn('close').onclick=()=>{if(!pending&&discard())el.close()}
 el.oncancel=e=>{e.preventDefault();if(preview)togglePreview();else if(outside)leaveRoom(false);else btn('close').click()}
 el.onclose=()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener('blur',blur);el.remove()}
 el.showModal();fields();palette();mode('brush')
 execute(async()=>{maps=(await rpc('list',{})).maps;library()})
}
