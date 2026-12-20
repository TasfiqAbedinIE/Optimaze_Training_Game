export const responseTypes={form:'Form',written:'Written answer',quiz:'Multiple choice'}
const formats={text:'Short text',paragraph:'Long text',number:'Number',date:'Date',select:'Dropdown'}
const newField=()=>({label:'',format:'text',required:true,options:[]})
export function configureResponse(n,kind,newChoice){
 const next=n.choices[0]?.next||''
 const question=kind!=='form'
 n.type=kind==='quiz'?'question':'dialogue'
 n.response={kind,fields:question?[{...newField(),label:'Your answer',format:kind==='quiz'?'radio':'paragraph',options:kind==='quiz'?['','']:[]}]:[newField()],key:''}
 routeResponse(n,newChoice,next)
}
function routeResponse(n,newChoice,next){
 const graded=n.response.kind==='quiz'||!!n.response.key.trim()
 n.type=graded?'question':'dialogue'
 n.choices=(graded?['Correct','Incorrect']:['Submit']).map((answer,i)=>({
  ...newChoice(i+1),next:n.choices[i]?.next||next,answer,effects:n.choices[i]?.effects||newChoice().effects
 }))
}
function optionIssue(options){
 if(options.length<2)return 'Enter at least 2 options, one per line.'
 if(options.length>12)return 'There are '+options.length+' options. Keep at most 12.'
 const seen=new Set()
 for(const [i,value] of options.entries()){
  if(value.length>160)return 'Shorten option '+(i+1)+' to 160 characters or fewer.'
  if(seen.has(value.trim()))return 'Duplicate option “'+value.trim()+'”.'
  seen.add(value.trim())
 }
}
export function responseIssue(n){
 const r=n.response
 if(!r)return
 if(!r.fields.length||r.fields.length>20)return 'Use 1 to 20 fields.'
 for(const [i,f] of r.fields.entries()){
  if(!f.label.trim())return 'Give field '+(i+1)+' a label.'
  if(['radio','select'].includes(f.format)){
   const issue=optionIssue(f.options)
   if(issue)return 'Field '+(i+1)+' (“'+f.label+'”) · '+issue
  }
 }
 if(r.kind==='quiz'&&(!r.key||!r.fields[0].options.includes(r.key)))return 'Choose the correct option.'
}
export function authorResponse(n,{box,field,btn,el,refresh,newChoice}){
 const r=n.response
 if(r.kind==='quiz')el(box,'p','Enter one option per line and select the correct answer. Connect both results below.')
 if(r.kind==='written'){
  const key=field(box,'Accepted answer (optional)',r.key,v=>r.key=v)
  key.maxLength=500
  key.onchange=()=>{
   r.key=r.key.trim()
   if(Boolean(r.key)!==(n.type==='question')){
    routeResponse(n,newChoice,n.choices[0].next);refresh()
   }
  }
  el(box,'p','Leave blank for open responses. Grading ignores capitalization and surrounding spaces.')
  return
 }
 for(const [i,f] of r.fields.entries()){
  const row=el(box,'div','','option')
  if(r.kind==='form'){
   field(row,'Field '+(i+1)+' label',f.label,v=>f.label=v).maxLength=100
   field(row,'Field type',f.format,v=>{f.format=v;f.options=v==='select'?['','']:[];refresh()},Object.entries(formats))
   field(row,'Requirement',f.required?'Required':'Optional',v=>f.required=v==='Required',['Required','Optional'])
  }
  if(f.format==='select'||f.format==='radio'){
   const choices=field(row,'Options (one per line)',f.options.join('\n'),v=>{
    f.options=v.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
    if(key){r.key=r.key.trim();fill()}
    hint.textContent=optionIssue(f.options)||f.options.length+' options'
   },null,'textarea')
   choices.rows=5
   const hint=el(row,'p',optionIssue(f.options)||f.options.length+' options')
   hint.setAttribute('aria-live','polite')
   let key
   function fill(){
    key.replaceChildren(new Option('Choose an answer',''),...f.options.filter(s=>s.trim()).map(o=>new Option(o,o)))
    key.value=r.key
   }
   if(r.kind==='quiz'){
    key=field(row,'Correct option',r.key,v=>r.key=v,[])
    fill()
   }
  }
  if(i)btn(row,'Move up',()=>{r.fields.splice(i-1,0,...r.fields.splice(i,1));refresh()})
  if(r.fields.length>1)btn(row,'Remove field',()=>{r.fields.splice(i,1);refresh()})
 }
 if(r.kind==='form'&&r.fields.length<20)btn(box,'+ Add field',()=>{r.fields.push(newField());refresh()})
}
export function responseForm(parent,node,submit){
 const form=document.createElement('form')
 form.className='responseForm'
 const controls=node.response.fields.map((f,i)=>{
  const label=document.createElement(f.format==='radio'?'fieldset':'label')
  form.append(label)
  const title=f.label+(f.required?' *':'')
  if(f.format==='radio'){
   const legend=document.createElement('legend');legend.textContent=title;label.append(legend)
   for(const text of f.options){
    const option=document.createElement('label'),input=document.createElement('input')
    input.type='radio';input.name='option';input.value=text;input.required=true
    option.append(input,text);label.append(option)
   }
   return ()=>form.elements.option.value
  }
  const input=document.createElement(f.format==='select'?'select':f.format==='paragraph'?'textarea':'input')
  if(f.format==='select')input.append(new Option('Choose…',''),...f.options.map(o=>new Option(o,o)))
  else if(f.format==='paragraph'){input.rows=3;input.maxLength=2000}
  else{input.type=f.format;input.maxLength=300;if(f.format==='number')input.step='any'}
  input.required=f.required
  input.oninput=()=>input.setCustomValidity(f.required&&!input.value.trim()?'Enter a response.':'')
  label.append(title,input)
  return ()=>f.format==='select'?input.value:input.value.trim()
 })
 const note=document.createElement('div')
 note.className='responseNote'
 note.textContent=parent.id==='body'?'* Required. Your answers are saved for the training owner to review.':'Preview only. Answers are not saved.'
 form.append(note)
 const button=document.createElement('button')
 button.textContent=node.response.kind==='form'?'Submit form':'Submit answer'
 form.append(button)
 form.onsubmit=e=>{e.preventDefault();submit(controls.map(read=>read()))}
 parent.append(form)
}
export function previewChoice(n,values){
 const {kind,key}=n.response
 const ok=!key||(kind==='quiz'?values[0]===key:values[0].toLowerCase()===key.trim().toLowerCase())
 return n.choices[ok?0:1].id
}
