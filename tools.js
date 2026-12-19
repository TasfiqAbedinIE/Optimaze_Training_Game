export function toolbox(show,read,save){
 const $=s=>document.querySelector(s)
 const panel=$('#tools'),[notes,,calc,watch]=panel.children
 notes.onclick=()=>{
  show('<h2>Notes</h2><textarea maxlength="10000" rows="10" placeholder="Write your observations…"></textarea><button>Save notes</button><span role="status"></span>')
  const area=$('textarea'),status=$('#body span'),btn=$('#body button')
  area.value=read()
  area.oninput=()=>status.textContent='Unsaved'
  btn.onclick=async()=>{
   area.disabled=btn.disabled=true
   status.textContent='Saving…'
   try{await save(area.value);status.textContent='Saved'}
   catch(e){status.textContent=e.message}
   finally{area.disabled=btn.disabled=false}
  }
 }
 calc.onclick=()=>{
  show('<h2>Calculator</h2><output>0</output><div id="pad"></div>')
  let a=0,op='',fresh=true
  const screen=$('output')
  for(const key of 'C ± % ÷ 7 8 9 × 4 5 6 − 1 2 3 + 0 . ⌫ ='.split(' ')){
   const b=document.createElement('button')
   b.textContent=key
   $('#pad').append(b)
   b.onclick=()=>{
    let s=screen.value
    if(key==='C'||s==='Error'){a=0;op='';fresh=true;screen.value='0';return}
    if(/[0-9.]/.test(key)){
     if(fresh)s='0'
     fresh=false
     if(key==='.')screen.value=s.includes('.')?s:s+'.'
     else if(s.length<15)screen.value=s==='0'?key:s+key
     return
    }
    if(key==='⌫'){screen.value=s.slice(0,-1).replace(/^-$/,'')||'0';return}
    const n=Number(s)
    if(key==='±'||key==='%'){screen.value=key==='±'?-n:n/100;return}
    if(!fresh||!op)a=({'÷':a/n,'×':a*n,'−':a-n,'+':a+n})[op]??n
    screen.value=Number.isFinite(a)?Number(a.toPrecision(12)):'Error'
    op=key==='='?'':key
    fresh=true
   }
  }
 }
 let elapsed=0,start=null,timer
 panel.reset=()=>{elapsed=0;start=null;clearInterval(timer)}
 watch.onclick=()=>{
  show('<h2>Stopwatch</h2><output></output><button></button><button id="zero">Reset</button>')
  const out=$('output'),toggle=$('#body button')
  function render(){
   const ms=elapsed+(start===null?0:Date.now()-start)
   out.value=[Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(Math.floor(ms/10)%100).padStart(2,'0')
   toggle.textContent=start===null?'Start':'Pause'
  }
  toggle.onclick=()=>{
   if(start===null)start=Date.now()
   else{elapsed+=Date.now()-start;start=null}
   render()
  }
  $('#zero').onclick=()=>{elapsed=0;start=null;render()}
  render()
  timer=setInterval(render,30)
  $('dialog').addEventListener('close',()=>clearInterval(timer),{once:true})
 }
 return panel
}
