import test from 'node:test';import assert from 'node:assert/strict';import {initGoals} from '../public/goals.js';import {createGoalsStore,GOALS_EVENT} from '../public/goals-store.js';const {parseHTML}=await import(process.env.DOM_TEST_MODULE||'linkedom');
function setup(){const {document}=parseHTML('<section id="host"></section>');globalThis.document=document;const writes=[],values={'long-term':'장기 목표 기록','year-2026':'올해 목표','month-2026-12':'12월 집중 목표'},store={watchGoals:onData=>{onData(values);return ()=>{};},saveGoal:async(key,text)=>writes.push({key,text})},data={store},ui=initGoals({host:document.getElementById('host'),getData:()=>data,today:()=> '2026-12-16',delay:100000});return {document,store,data,ui,writes};}
test('goals hierarchy shows all months vertically and keeps year records separate',async()=>{const h=setup();try{const grid=h.document.querySelector('.goals-grid');assert.deepEqual([...grid.children].map(el=>el.className),['goal-card goals-long','goal-card goals-short','goals-remember-spread','goals-reflections','goals-monthly-section']);assert.equal(h.document.querySelectorAll('.goals-month-list .goal-card').length,5);assert.equal(h.document.querySelector('#goal-long').hidden,true);h.document.querySelector('.goals-long .goal-edit').click();assert.equal(h.document.querySelector('#goal-long').hidden,false);assert.deepEqual([...h.document.querySelectorAll('.goals-reflections h2')].map(el=>el.textContent),['내가 잘하는 것','내가 좋아하는 것','개선 필요한 것']);assert.equal(h.document.querySelectorAll('.goals-month-list h2')[1].textContent,'26/11');assert.equal(h.document.querySelectorAll('.goals-month-list h2')[2].textContent,'26/12');assert.match(h.document.querySelector('.goals-long h2').textContent,/3년/);assert.match(h.document.querySelector('.goals-short h2').textContent,/1년 내/);const december=h.document.querySelector('#goal-month-2'),january=h.document.querySelector('#goal-month-3');assert.equal(december.value,'12월 집중 목표');december.value='12월 새로운 목표';december.oninput();january.value='1월 목표';january.oninput();await h.ui.flush();assert.ok(h.writes.some(row=>row.key==='month-2026-12'&&row.text==='12월 새로운 목표'));assert.ok(h.writes.some(row=>row.key==='month-2027-01'&&row.text==='1월 목표'));const remember=h.document.querySelector('#goal-remember');remember.value='나의 기준';remember.oninput();await h.ui.flush();h.document.querySelector('.goals-year-next').click();assert.equal(december.value,'');assert.equal(january.value,'');assert.equal(remember.value,'나의 기준');h.document.querySelector('.goals-year-prev').click();assert.equal(december.value,'12월 새로운 목표');}finally{h.ui.close();}});

test('dragging monthly cards crosses years without losing the original month draft',async()=>{const h=setup();try{assert.equal(h.document.querySelector('.goals-month-slider'),null);assert.equal(h.document.querySelector('.goals-slide-next'),null);const input=h.document.querySelector('#goal-month-2');input.value='12월 계획';input.oninput();const viewport=h.document.querySelector('.goals-month-viewport'),target=h.document.querySelector('.goals-month-list');const pointer=x=>({pointerId:1,button:0,clientX:x,target});viewport.onpointerdown(pointer(400));viewport.onpointermove(pointer(90));viewport.onpointerup(pointer(90));await h.ui.flush();assert.ok(h.writes.some(row=>row.key==='month-2026-12'&&row.text==='12월 계획'));assert.deepEqual([...h.document.querySelectorAll('.goals-month-list h2')].slice(1,4).map(el=>el.textContent),['26/12','27/1','27/2']);assert.equal(input.hidden,true);viewport.onpointerdown(pointer(90));viewport.onpointermove(pointer(400));viewport.onpointerup(pointer(400));assert.equal(input.value,'12월 계획');const edit=h.document.querySelector('.goals-monthly .goal-edit');viewport.onpointerdown({...pointer(400),target:edit});viewport.onpointermove(pointer(90));viewport.onpointerup(pointer(90));assert.equal(input.value,'12월 계획');}finally{h.ui.close();}});

test('current month is highlighted and restored; reminder spread saves both columns',async()=>{const h=setup();try{assert.equal(h.document.querySelector('.is-current-month h2').textContent,'26/12');const viewport=h.document.querySelector('.goals-month-viewport');viewport.onkeydown({target:viewport,key:'ArrowRight',preventDefault(){}});viewport.onkeydown({target:viewport,key:'ArrowRight',preventDefault(){}});h.document.querySelector('.goals-current-month').click();assert.equal(h.document.querySelector('#goal-month-2').value,'12월 집중 목표');assert.equal(h.document.querySelector('.is-current-month h2').textContent,'26/12');const left=h.document.querySelector('#goal-remember'),right=h.document.querySelector('#goal-remember-right');assert.equal(left.hidden,true);assert.equal(right.hidden,true);h.document.querySelector('.goals-remember-spread>.goal-card-heading .goal-edit').click();assert.equal(left.hidden,false);assert.equal(right.hidden,false);left.value='왼쪽 기록';left.oninput();right.value='오른쪽 기록';right.oninput();await h.ui.flush();assert.ok(h.writes.some(row=>row.key==='remember'&&row.text==='왼쪽 기록'));assert.ok(h.writes.some(row=>row.key==='remember-right'&&row.text==='오른쪽 기록'));}finally{h.ui.close();}});

test('trait chips save evidence, keep failed drafts and clear private text on account changes',async()=>{const h=setup();try{const group=h.document.querySelector('.goals-likes'),form=group.querySelector('form'),input=group.querySelector('.trait-new');assert.equal(group.querySelector('.goal-edit'),null);input.value='글쓰기';form.onsubmit({preventDefault(){}});assert.equal(group.querySelector('.trait-chip').textContent,'글쓰기');assert.equal(group.querySelector('dialog').hidden,true);group.querySelector('.trait-chip').click();const reason=group.querySelector('.trait-reason');reason.value='매일 기록하고 즐겁게 쓴다';reason.oninput();await h.ui.flush();assert.ok(h.writes.some(row=>row.key.startsWith('trait-likes-')&&JSON.parse(row.text).reason===reason.value));h.store.saveGoal=async()=>{throw Error('network')};reason.value='실패해도 남는 초안';reason.oninput();await h.ui.flush();assert.match(group.querySelector('.trait-status').textContent,/저장 실패/);assert.equal(reason.value,'실패해도 남는 초안');h.data.store=null;h.ui.render();assert.equal(reason.value,'');assert.equal(group.querySelector('.trait-detail').hidden,true);assert.equal(input.disabled,true);}finally{h.ui.close();}});

test('goal writes use owner-scoped existing task schema and reject invalid periods or excess length',async()=>{let saved;const fs={doc:(db,...path)=>path,serverTimestamp:()=> 'server-time',setDoc:async(path,data)=>saved={path,data}};const store=createGoalsStore(fs,{},['users','owner']);await store.saveGoal('month-2026-12','꾸준히 운동하기');assert.deepEqual(saved,{path:['users','owner','tasks','personal-goal-month-2026-12'],data:{eventId:GOALS_EVENT,label:'꾸준히 운동하기',done:false,updatedAt:'server-time'}});await assert.rejects(store.saveGoal('../outside','bad'));await assert.rejects(store.saveGoal('month-2026-13','bad'));await assert.rejects(store.saveGoal('likes','a'.repeat(1001)));});

test('legacy personal notes remain visible as chips until explicitly changed',()=>{const {document}=parseHTML('<section id="host"></section>');globalThis.document=document;const values={strengths:'꾸준함\n매일 기록하는 습관'},store={watchGoals:cb=>{cb(values);return ()=>{};},saveGoal:async()=>{throw Error('should not write')}};const ui=initGoals({host:document.getElementById('host'),getData:()=>({store}),today:()=> '2026-12-16'});try{const group=document.querySelector('.goals-strengths');assert.equal(group.querySelector('.trait-chip').textContent,'꾸준함');group.querySelector('.trait-chip').click();assert.equal(group.querySelector('.trait-reason').value,values.strengths);}finally{ui.close();}});

test('trait evidence opens as a modal dialog and supports X and Escape closing',()=>{const h=setup();try{const group=h.document.querySelector('.goals-improve'),form=group.querySelector('form'),dialog=group.querySelector('dialog');let opens=0,closes=0;dialog.showModal=()=>{opens++;dialog.open=true;};dialog.close=()=>{closes++;dialog.open=false;};group.querySelector('.trait-new').value='시간 관리';form.onsubmit({preventDefault(){}});assert.equal(opens,0);assert.equal(dialog.hidden,true);assert.equal(group.querySelector('.trait-new').value,'');group.querySelector('.trait-chip').click();assert.equal(opens,1);assert.equal(dialog.hidden,false);group.querySelector('.trait-modal-dismiss').click();assert.equal(dialog.hidden,true);assert.equal(closes,1);group.querySelector('.trait-chip').click();assert.equal(opens,2);let prevented=false;dialog.oncancel({preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(dialog.hidden,true);assert.equal(closes,2);}finally{h.ui.close();}});

test('trait up/down ordering persists separately without changing evidence text',async()=>{const h=setup();try{const group=h.document.querySelector('.goals-strengths'),form=group.querySelector('form'),input=group.querySelector('.trait-new');for(const title of ['첫 항목','둘째 항목','셋째 항목']){input.value=title;form.onsubmit({preventDefault(){}});}const titles=()=>[...group.querySelectorAll('.trait-chip')].map(node=>node.textContent);assert.deepEqual(titles(),['첫 항목','둘째 항목','셋째 항목']);group.querySelectorAll('.trait-row')[2].querySelector('.trait-grip').onkeydown({key:'ArrowUp',preventDefault(){}});assert.deepEqual(titles(),['첫 항목','셋째 항목','둘째 항목']);await h.ui.flush();assert.equal(h.writes.filter(row=>row.key.startsWith('trait-strengths-')).length,3);assert.ok(h.writes.some(row=>row.key.startsWith('trait-position-strengths-')));assert.equal(group.querySelector('.trait-modal').hidden,true);}finally{h.ui.close();}});

test('grip dragging changes order only on drop, and cancelling leaves the order intact',async()=>{const h=setup();try{const group=h.document.querySelector('.goals-likes'),input=group.querySelector('.trait-new'),form=group.querySelector('form');for(const title of ['하나','둘','셋']){input.value=title;form.onsubmit({preventDefault(){}});}const titles=()=>[...group.querySelectorAll('.trait-chip')].map(node=>node.textContent);const list=[...group.querySelectorAll('.trait-row')];list.forEach((node,index)=>node.getBoundingClientRect=()=>({top:index*50,bottom:index*50+40}));const grip=list[2].querySelector('.trait-grip'),event=y=>({pointerId:1,button:0,clientY:y,preventDefault(){}});grip.onpointerdown(event(120));grip.onpointermove(event(5));assert.deepEqual(titles(),['하나','둘','셋']);grip.onpointerup(event(5));assert.deepEqual(titles(),['셋','하나','둘']);const reordered=[...group.querySelectorAll('.trait-row')];reordered.forEach((node,index)=>node.getBoundingClientRect=()=>({top:index*50,bottom:index*50+40}));const next=reordered[0].querySelector('.trait-grip');next.onpointerdown(event(20));next.onpointermove(event(150));next.onpointercancel(event(150));assert.deepEqual(titles(),['셋','하나','둘']);assert.equal(group.querySelector('dialog').hidden,true);await h.ui.flush();}finally{h.ui.close();}});

test('all reflection groups default to medium and save ratings separately from text',async()=>{
 const h=setup();
 try{
  for(const type of ['strengths','likes','improve']){
   const group=h.document.querySelector('.goals-'+type);
   group.querySelector('.trait-new').value='연습';
   group.querySelector('form').onsubmit({preventDefault(){}});
   const picker=()=>group.querySelector('.trait-level');
   assert.deepEqual([...picker().querySelectorAll('button')].map(o=>o.textContent),['★','★','☆']);
   assert.equal(picker().dataset.level,'중');
   const key=group.querySelector('.trait-row').dataset.key;
   await h.ui.flush();
   const before=h.writes.length;
   for(const level of ['상','하','중']){
    picker().children[['하','중','상'].indexOf(level)].click();
    await h.ui.flush();
    assert.equal(picker().dataset.level,level);
    assert.equal(h.writes.at(-1).key,key.replace('trait-','trait-level-'));
    assert.equal(h.writes.at(-1).text,level);
   }
   assert.equal(h.writes.length-before,3);
   assert.equal(group.querySelector('.trait-chip').textContent,'연습');
   assert.equal(group.querySelector('dialog').hidden,true);
  }
 }finally{h.ui.close();}
});

test('existing traits read saved levels and fall back to medium without rewriting evidence',()=>{
 const {document}=parseHTML('<section id="host"></section>');
 globalThis.document=document;
 const values={
  strengths:'기존 메모',
  'trait-likes-a':JSON.stringify({title:'음악',reason:'좋아하는 곡'}),
  'trait-level-likes-a':'하',
  'trait-improve-b':JSON.stringify({title:'기록',reason:''}),
  'trait-level-improve-b':'unknown'
 };
 const store={watchGoals:cb=>{cb(values);return ()=>{};},saveGoal:async()=>assert.fail('unexpected write')};
 const ui=initGoals({host:document.getElementById('host'),getData:()=>({store})});
 try{
  assert.deepEqual([...document.querySelectorAll('.trait-level')].map(el=>el.dataset.level),['중','하','중']);
  document.querySelector('.goals-likes .trait-chip').click();
  assert.equal(document.querySelector('.goals-likes .trait-reason').value,'좋아하는 곡');
 }finally{ui.close();}
});

test('level storage uses the approved groups and rejects malformed keys',async()=>{
 const fs={doc:(db,...path)=>path,serverTimestamp:()=>0,setDoc:async()=>{}};
 const store=createGoalsStore(fs,{},['users','owner']);
 await store.saveGoal('trait-level-strengths-legacy','중');
 await store.saveGoal('trait-level-likes-a-1','상');
 await store.saveGoal('trait-level-improve-abc','하');
 await assert.rejects(store.saveGoal('trait-level-unknown-a','중'));
 await assert.rejects(store.saveGoal('trait-level-likes-../b','중'));
});

test('ratings sort high first and grip moves stay within ties',()=>{
 const h=setup();
 try{
  const g=h.document.querySelector('.goals-likes');
  for(const t of ['a','b','c','d']){
   g.querySelector('.trait-new').value=t;
   g.querySelector('form').onsubmit({preventDefault(){}});
  }
  const order=()=>[...g.querySelectorAll('.trait-chip')].map(c=>c.textContent).join('');
  g.querySelectorAll('.trait-level')[0].children[0].click();
  g.querySelectorAll('.trait-level')[2].children[2].click();
  assert.equal(order(),'dbca');
  const up=i=>g.querySelectorAll('.trait-grip')[i].onkeydown({key:'ArrowUp',preventDefault(){}});
  up(2);assert.equal(order(),'dcba');
  up(1);assert.equal(order(),'dcba');
  up(3);assert.equal(order(),'dcba');
 }finally{h.ui.close();}
});
