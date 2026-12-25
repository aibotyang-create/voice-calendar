import {packNote} from '../public/rich-note.js';
import test from 'node:test';import assert from 'node:assert/strict';import {initKoinPlans} from '../public/koin-plans.js';import {createKoinStore,KOIN_EVENT} from '../public/koin-store.js';const {parseHTML}=await import(process.env.DOM_TEST_MODULE||'linkedom');
test('team planning boxes default to reading, save independently and clear on account changes',async()=>{const {document}=parseHTML('<main></main>');globalThis.document=document;const writes=[],data={store:{watchKoinPlan:(key,emit)=>{emit(key==='month'?'한달간 기록':'');return ()=>{};},saveKoinPlan:async(key,text)=>writes.push({key,text})}};const ui=initKoinPlans({host:document.querySelector('main'),getData:()=>data,delay:100000});try{assert.deepEqual([...document.querySelectorAll('h2')].map(el=>el.textContent),['한달간 목표','이번주 목표','앞으로 해야할 것']);const box=document.querySelector('.koin-plan-week'),input=box.querySelector('.koin-plan-input');assert.equal(input.hidden,true);box.querySelector('.koin-plan-edit').click();assert.equal(input.hidden,false);input.value='이번 주 출시\n콘텐츠 준비';input.oninput();await ui.flush();assert.deepEqual(writes,[{key:'week',text:'이번 주 출시\n콘텐츠 준비'}]);data.store=null;ui.render();assert.equal(input.value,'');assert.equal(input.disabled,true);assert.equal(document.querySelector('.koin-plan-month .koin-plan-reader').textContent,'아직 적어둔 내용이 없어요.');}finally{ui.close();}});
test('failed team planning save retains draft for retry',async()=>{const {document}=parseHTML('<main></main>');globalThis.document=document;let fail=true;const data={store:{watchKoinPlan:(key,emit)=>{emit('');return ()=>{};},saveKoinPlan:async()=>{if(fail)throw Error('offline');}}},ui=initKoinPlans({host:document.querySelector('main'),getData:()=>data,delay:100000});try{const input=document.querySelector('.koin-plan-input');document.querySelector('.koin-plan-edit').click();input.value='유지할 목표';input.oninput();await ui.flush();assert.equal(input.value,'유지할 목표');assert.equal(document.querySelector('.koin-plan-retry').hidden,false);fail=false;await ui.flush();assert.equal(document.querySelector('.koin-plan-retry').hidden,true);}finally{ui.close();}});
test('Koin plans use distinct existing task records and stay outside member checklists',async()=>{let write;const fs={doc:(db,...path)=>path,setDoc:async(path,data)=>write={path,data},serverTimestamp:()=> 'time'},store=createKoinStore(fs,{},['users','owner']);await store.saveKoinPlan('future','계획 기록');assert.deepEqual(write,{path:['users','owner','tasks','koin-plan-future'],data:{eventId:KOIN_EVENT,label:'계획 기록',done:false,updatedAt:'time'}});await assert.rejects(store.saveKoinPlan('unknown','기록'));});


test('all three Koin plans preserve bold, italic and strike styling after save and view mode',async()=>{const {document}=parseHTML('<main></main>');globalThis.document=document;const writes=[],store={watchKoinPlan:(key,emit)=>{emit('기존 기록');return ()=>{};},saveKoinPlan:async(key,text)=>writes.push({key,text})},ui=initKoinPlans({host:document.querySelector('main'),getData:()=>({store}),delay:100000});try{for(const box of document.querySelectorAll('.koin-plan')){box.querySelector('.koin-plan-edit').click();const input=box.querySelector('.koin-plan-input');input.value=packNote([['서식 있는 목표',7]]);input.oninput();}await ui.flush();assert.deepEqual(writes.map(row=>row.key),['month','week','future']);for(const box of document.querySelectorAll('.koin-plan')){box.querySelector('.koin-plan-edit').click();assert.equal(box.querySelector('.koin-plan-reader strong').textContent,'서식 있는 목표');assert.equal(box.querySelector('.koin-plan-reader em').textContent,'서식 있는 목표');assert.equal(box.querySelector('.koin-plan-reader s').textContent,'서식 있는 목표');assert.equal(box.querySelector('.rich-note-toolbar').hidden,true);}}finally{ui.close();}});

test('autosave echoes keep the live Koin editor intact during Korean composition',async()=>{
 const {document,Event}=parseHTML('<main></main>');
 globalThis.document=document;
 const watches=new Map(),writes=[];
 let acknowledge;
 const store={
  watchKoinPlan(key,emit){watches.set(key,emit);emit('목표 작성');return ()=>{};},
  saveKoinPlan(key,text){writes.push(text);return new Promise(resolve=>{acknowledge=resolve;});}
 };
 const ui=initKoinPlans({host:document.querySelector('main'),getData:()=>({store}),delay:100000});
 try{
  const box=document.querySelector('.koin-plan-future'),edit=box.querySelector('.koin-plan-edit');
  const input=box.querySelector('.koin-plan-input');
  edit.click();
  const node=input.firstChild;
  const attributes=[];
  const setAttribute=input.setAttribute.bind(input);
  input.setAttribute=(key,value)=>{attributes.push(key);setAttribute(key,value);};
  node.nodeValue='목표 새로 작성';
  input.dispatchEvent(new Event('input'));
  const pending=ui.flush();
  node.nodeValue='목표 새로 ㅎ작성';
  const partial=new Event('input');
  Object.defineProperty(partial,'isComposing',{value:true});
  input.dispatchEvent(partial);
  acknowledge();
  await pending;
  watches.get('future')('목표 새로 작성');
  assert.equal(input.firstChild,node);
  assert.equal(input.value,'목표 새로 ㅎ작성');
  assert.deepEqual(writes,['목표 새로 작성']);
  assert.ok(!attributes.includes('contenteditable'));
  node.nodeValue='목표 새로 한글 작성';
  input.dispatchEvent(new Event('compositionend'));
  const finished=ui.flush();
  acknowledge();
  await finished;
  assert.deepEqual(writes,['목표 새로 작성','목표 새로 한글 작성']);
  edit.click();
  assert.equal(box.querySelector('.koin-plan-reader').textContent,writes.at(-1));
  edit.click();
  watches.get('future')('다른 탭에서 수정한 목표');
  assert.equal(input.value,writes.at(-1));
  edit.click();
  assert.equal(box.querySelector('.koin-plan-reader').textContent,'다른 탭에서 수정한 목표');
 }finally{ui.close();}
});
