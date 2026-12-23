export function rectangle(start,end){
 const a=Math.floor(start.x),b=Math.floor(start.y),c=Math.floor(end.x),d=Math.floor(end.y)
 return {x:Math.min(a,c),y:Math.min(b,d),w:Math.abs(a-c)+1,h:Math.abs(b-d)+1}
}
export const contains=(z,x,y)=>x>=z.x&&x<z.x+z.w&&y>=z.y&&y<z.y+z.h
export function atZone(layout,x,y){
 return layout?.zonePortals?.find(z=>contains(z,x,y))
}
export function zoneIssue(d,clear,doors){
 const zones=d.zonePortals||[]
 if(zones.length>32)return 'Use up to 32 zone portals per map.'
 for(const z of zones){
  if(z.x<0||z.y<0||z.x+z.w>d.width||z.y+z.h>d.height)return 'Keep zone portals inside the map.'
  if(zones.some(o=>o!==z&&z.x<o.x+o.w&&o.x<z.x+z.w&&z.y<o.y+o.h&&o.y<z.y+z.h))return 'Zone portals cannot overlap.'
  if(doors.some(([x,y],i)=>contains(z,x,y)&&(i<doors.length-1||z.portal?.exit?.activation!=='manual')))return 'Keep zone portals away from doors and the player start.'
  for(let y=z.y;y<z.y+z.h;y++)for(let x=z.x;x<z.x+z.w;x++){
   if(!clear(d,x+.5,y+.5)||d.tiles[y*d.width+x]==='D')return 'Draw the zone on clear, walkable terrain.'
  }
 }
}
export function drawZones(ctx,d,{size,left,top,selected,editing,preview}){

 ctx.save()
 for(const z of d.zonePortals||[]){
  const exit=z.portal.exit
  if(!editing&&!preview&&!exit?.visible)continue
  if(preview&&exit&&!exit.visible)continue
  const x=left+z.x*size,y=top+z.y*size,w=z.w*size,h=z.h*size
  if(exit){
   const label='EXIT · '+exit.label
   ctx.font='bold 11px system-ui';ctx.textAlign='center'
   const width=Math.min(d.width*size,154,ctx.measureText(label).width+12)
   const mid=Math.max(left+width/2,Math.min(left+d.width*size-width/2,x+w/2))
   const bar=y-top<18?y+h:y-17
   ctx.setLineDash([]);ctx.lineWidth=2;ctx.strokeStyle='#ffdc72'
   ctx.fillStyle='#ffce4055';ctx.fillRect(x,y,w,h);ctx.strokeRect(x,y,w,h)
   ctx.fillStyle='#13433a';ctx.fillRect(mid-width/2,bar,width,16)
   ctx.fillStyle='#ffdf89';ctx.fillText(label,mid,bar+12,width-6)
   continue
  }
  ctx.fillStyle='#17e3d347';ctx.fillRect(x,y,w,h)
  ctx.lineWidth=2;ctx.strokeStyle=z===selected?'#ffce40':'#065b61'
  ctx.setLineDash([5,3]);ctx.strokeRect(x,y,w,h)
  ctx.fillStyle='#114844';ctx.fillRect(x,y-17,Math.max(22,Math.min(180,ctx.measureText(z.portal.name).width+38)),17)
  ctx.fillStyle='white';ctx.textAlign='left';ctx.font='bold 12px system-ui'
  ctx.fillText((z.portal.twoWay?'↔ ':'→ ')+z.portal.name,x+4,y-4,166)
 }
 ctx.restore()
}
// Edge detection prevents immediate return on arrival, on reload, and on nested trips.
export function crossing(layout,entry,previous,current){
 const z=atZone(layout,current.x,current.y)
 if(z&&z.portal.exit?.activation!=='manual'&&!contains(z,previous.x,previous.y))return z
 if(entry?.twoWay){
  const near=p=>Math.hypot(entry.arrival.x-p.x,entry.arrival.y-p.y)<=.65
  if(near(current)&&!near(previous))return 'return'
 }
}

export function manualExit(layout,x,y){
 const z=atZone(layout,x,y)
 return z?.portal.exit?.activation==='manual'?z:null
}
