export const defaults={mode:'fill',zoom:2,follow:'center'}
export function cameraSize(w,h,width,height,settings=defaults){
 const x=w/width,y=h/height
 const scale=settings.mode==='fixed'?settings.zoom:settings.mode==='fit'?Math.min(x,y):Math.max(x,y)
 return [width*scale,height*scale].map(n=>Math.max(1,Math.round(n)))
}
export function cameraPanel(container,onChange){
 container.innerHTML=`<h3>Display &amp; camera</h3>
 <label>Screen mode<select id="cameraMode"><option value="fill">Fill screen</option><option value="fit">Fit entire map</option><option value="fixed">Fixed zoom</option></select></label>
 <label>Zoom<select id="cameraZoom">${[.5,1,1.5,2,3,4].map(n=>'<option value="'+n+'">'+n+'×</option>').join('')}</select></label>
 <label>Follow player<select id="cameraFollow"><option value="center">Center on player</option><option value="edge">Scroll near edges</option></select></label>
 <p>Walk preview uses these settings. Fill covers the screen and crops the edges. Fit shows the whole map.</p>`
 const [mode,zoom,follow]=container.querySelectorAll('select')
 function visibility(){
  zoom.parentElement.hidden=mode.value!=='fixed'
  follow.parentElement.hidden=mode.value==='fit'
 }
 container.onchange=()=>{visibility();onChange({mode:mode.value,zoom:Number(zoom.value),follow:follow.value})}
 return (settings=defaults)=>{
  mode.value=settings.mode;zoom.value=settings.zoom;follow.value=settings.follow;visibility()
 }
}
export function offset(player,length,total,current,settings){
 if(total<=length)return (length-total)/2
 const pad=Math.min(length*.28,130)
 const next=settings?.follow==='edge'?Math.min(length-pad-player,Math.max(pad-player,current)):length/2-player
 return Math.round(Math.max(length-total,Math.min(0,next)))
}
