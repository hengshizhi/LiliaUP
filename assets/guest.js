// Reading and navigation are already complete in HTML.
(()=>{
 const $=s=>document.querySelector(s)
 const doc=document.documentElement, id=document.body.dataset.chapter
 const box=$('.g-scroll'), body=$('.read-body'), saved=read('position')
 const params=new URLSearchParams(location.search)
 function read(key){try{return JSON.parse(localStorage.getItem('guest-reader:'+key))}catch{return null}}
 function save(key,value){try{localStorage.setItem('guest-reader:'+key,JSON.stringify(value))}catch{}}
 function theme(dark){
  doc.classList.toggle('dark',dark)
  $('#theme').textContent=dark?'☀':'☾'
  save('dark',dark)
 }
 doc.classList.add('g-js')
 theme(read('dark')===true)
 $('#theme').onclick=()=>theme(!doc.classList.contains('dark'))
 function resumeLink(){
  const last=read('position')
  const resume=[...document.querySelectorAll('[data-id]')].find(a=>a.dataset.id===last?.id)
  if(resume){
   $('.g-last')?.classList.remove('g-last')
   const start=$('.g-start')
   start.href=resume.href
   start.textContent='继续阅读　第 '+Number(resume.firstElementChild.textContent)+' 章  →'
   resume.classList.add('g-last')
  }
 }
 if(!id){
  resumeLink()
  window.addEventListener('pageshow',resumeLink)
 }else{
  const blocks=body.children
  let size=Number(read('size'))||19, restoring=true, timer
  function font(change){
   size=Math.max(15,Math.min(29,size+change))
   box.style.setProperty('--reader-size',size+'px')
   $('#smaller').disabled=size===15
   $('#bigger').disabled=size===29
   save('size',size)
  }
  font(0)
  function position(){
   const y=box.getBoundingClientRect().top
   const block=Array.from(blocks).findIndex(el=>el.getBoundingClientRect().bottom>y)
   return {id,block,offset:blocks[block]?y-blocks[block].getBoundingClientRect().top:0,
    top:box.scrollTop,bottom:box.scrollTop>0&&box.scrollHeight-box.clientHeight-box.scrollTop<2}
  }
  function restore(p){
   if(p?.id!==id)return
   if(p.bottom)box.scrollTop=box.scrollHeight
   else if(blocks[p.block])box.scrollTop+=blocks[p.block].getBoundingClientRect().top-box.getBoundingClientRect().top+p.offset
   else box.scrollTop=p.top||0
  }
  for(const [selector,delta] of [['#smaller',-2],['#bigger',2]]){
   $(selector).onclick=()=>{const p=position();font(delta);restore(p)}
  }
  function start(){
   if(!restoring)return
   if(params.has('at')){
    const el=body.querySelectorAll('p,h1,h2,h3,h4,h5,h6,pre')[Number(params.get('at'))]
    el?.scrollIntoView({block:'center'})
    el?.animate?.([{backgroundColor:'#c19a5344'},{backgroundColor:'transparent'}],{duration:2000})
   }else if(!params.has('play'))restore(saved)
  }
  start()
  for(const event of ['wheel','touchstart','pointerdown','keydown'])window.addEventListener(event,()=>{restoring=false},{passive:true})
  body.addEventListener('load',start,true)
  function remember(){save('position',position());timer=null}
  box.addEventListener('scroll',()=>{if(!timer)timer=setTimeout(remember,160)})
  window.addEventListener('pagehide',remember)
  window.addEventListener('pageshow',e=>{if(e.persisted)remember()})
  remember()
 }
 const loads=new Map()
 function load(name){
  if(!loads.has(name))loads.set(name,new Promise((resolve,reject)=>{
   const tag=document.createElement('script')
   tag.src='assets/'+name+'.js'
   tag.onload=resolve
   tag.onerror=()=>{loads.delete(name);reject(new Error('资源加载失败'))}
   document.head.appendChild(tag)
  }))
  return loads.get(name)
 }
 async function open(action,auto=false){
  const message=$('#message')
  try{
   message.hidden=false;message.textContent='正在打开…'
   await load('guest-tools')
   await window.openGuest(action,auto)
   message.hidden=true
  }catch{
   message.textContent='未能打开，请检查站点文件后重试'
   setTimeout(()=>message.hidden=true,3500)
  }
 }
 document.querySelectorAll('[data-open]').forEach(el=>el.onclick=()=>open(el.dataset.open))
 if(params.has('map'))open('map')
 else if(id&&params.has('play'))open('listen',true)
})()
