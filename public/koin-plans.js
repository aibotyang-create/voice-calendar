import {createRichEditor,renderNote,noteText} from './rich-note.js';
export const KOIN_PLANS=[{id:'month',title:'한달간 목표',icon:'◷'},{id:'week',title:'이번주 목표',icon:'◎'},{id:'future',title:'앞으로 해야할 것',icon:'↗'}];
const el=(tag,cls,text)=>{const node=document.createElement(tag);node.className=cls;if(text!==undefined)node.textContent=text;return node;};

export function initKoinPlans({host,getData,delay=700}){
 const section=el('div','koin-plans');
 host.append(section);
 const cards=[];
 let owner,stops=[];

 function showStatus(card){
  card.retry.hidden=!card.error;
  card.status.textContent=card.error?'저장 실패 · '+card.error:card.saving?'저장 중…':card.dirty?'저장 대기 중':card.text?'저장됨':'';
 }

 function showReader(card){
  renderNote(card.reader,card.text||'아직 적어둔 내용이 없어요.');
  card.reader.classList.toggle('is-empty',!noteText(card.text));
 }

 function showMode(card){
  card.input.hidden=!card.editing;
  card.input.toolbar.hidden=!card.editing;
  card.reader.hidden=card.editing;
  card.edit.textContent=card.editing?'완료':'편집';
  card.edit.disabled=!owner||!card.loaded;
  card.input.disabled=card.edit.disabled;
  if(!card.editing)showReader(card);
  showStatus(card);
 }

 async function save(card){
  const bound=owner;
  if(!bound||!card.loaded||!card.dirty||card.saving)return;
  clearTimeout(card.timer);
  const version=card.version,text=card.text;
  card.saving=true;
  card.error='';
  showStatus(card);
  let success=false;
  try{
   await bound.saveKoinPlan(card.id,text);
   if(owner!==bound)return;
   success=true;
   if(card.version===version)card.dirty=false;
  }catch(error){
   if(owner===bound)card.error=error.message;
  }finally{
   if(owner===bound){
    card.saving=false;
    showStatus(card);
    if(success&&card.dirty)save(card);
   }
  }
 }

 for(const spec of KOIN_PLANS){
  const box=el('section','koin-plan koin-plan-'+spec.id),heading=el('div','koin-plan-heading');
  const edit=el('button','koin-plan-edit','편집');
  const input=createRichEditor({className:'koin-plan-input',label:spec.title,placeholder:spec.title+'를 자유롭게 적어보세요.'});
  const reader=el('div','koin-plan-reader'),footer=el('div','koin-plan-footer');
  const status=el('span','koin-plan-status'),retry=el('button','koin-plan-retry','다시 저장');
  edit.type=retry.type='button';
  status.setAttribute('role','status');
  heading.append(el('span','koin-plan-icon',spec.icon),el('h2','',spec.title),edit);
  footer.append(status,retry);
  box.append(heading,reader,input.toolbar,input,footer);
  section.append(box);
  const card={...spec,edit,input,reader,status,retry,text:'',loaded:false,dirty:false,saving:false,error:'',editing:false,version:0,timer:null};
  cards.push(card);
  input.oninput=()=>{
   if(!owner||!card.loaded||!card.editing)return;
   card.text=input.value;
   card.dirty=true;
   card.version++;
   card.error='';
   clearTimeout(card.timer);
   card.timer=setTimeout(()=>save(card),delay);
   showStatus(card);
  };
  input.onblur=()=>save(card);
  edit.onclick=()=>{
   if(card.editing)save(card);
   else input.value=card.text;
   card.editing=!card.editing;
   showMode(card);
   if(card.editing)input.focus();
  };
  retry.onclick=()=>save(card);
 }

 function reset(card){
  clearTimeout(card.timer);
  card.version++;
  Object.assign(card,{text:'',loaded:false,dirty:false,saving:false,error:'',editing:false});
  card.input.value='';
  showMode(card);
 }

 function render(){
  const store=getData().store;
  if(owner===store)return;
  for(const stop of stops)stop();
  stops=[];
  owner=store;
  for(const card of cards){
   reset(card);
   if(!store)continue;
   stops.push(store.watchKoinPlan(card.id,text=>{
    if(owner!==store)return;
    const firstSnapshot=!card.loaded;
    card.loaded=true;
    if(!card.dirty&&!card.saving)card.text=text;
    // Hydrate the editor on entry only. The live DOM owns the caret and IME composition.
    if(firstSnapshot)showMode(card);
    else if(!card.editing)showReader(card);
    showStatus(card);
   },error=>{
    if(owner===store){card.error=error.message;showStatus(card);}
   }));
  }
 }

 render();
 return {render,flush:()=>Promise.all(cards.map(save)),close(){
  for(const stop of stops)stop();
  stops=[];
  owner=null;
  for(const card of cards)reset(card);
 }};
}
