const el=(tag,cls,text)=>{const node=document.createElement(tag);node.className=cls;if(text!==undefined)node.textContent=text;return node;};
export function initGoalTraits({host,getValues,update}){
 let owner,ready=false;const groups=[];
 const specs=[['strengths','내가 잘하는 것','✧'],['likes','내가 좋아하는 것','♡'],['improve','개선 필요한 것','↗']];
 const parse=(key,value)=>{if(!value)return null;try{const row=JSON.parse(value);if(row&&typeof row.title==='string'&&typeof row.reason==='string')return {key,...row};}catch{}return {key,title:value.split('\n').find(line=>line.trim())?.trim().slice(0,80)||'기존 기록',reason:value};};
 for(const [type,title,icon] of specs){const box=el('section','goal-card goals-'+type),heading=el('div','goal-card-heading'),copy=el('div','');copy.append(el('h2','',title),el('p','goal-hint','별점순 정렬 · 같은 별점끼리 순서 이동'));heading.append(el('span','goal-icon',icon),copy);const list=el('div','trait-list'),form=el('form','trait-add'),input=el('input','trait-new'),add=el('button','trait-add-button','+ 추가');input.placeholder='항목 추가';input.maxLength=80;input.setAttribute('aria-label',title+' 항목 추가');add.type='submit';form.append(input,add);const panel=el('dialog','trait-detail trait-modal');panel.hidden=true;panel.setAttribute('aria-label',title+' · 항목과 근거');const modalHeading=el('div','trait-modal-heading'),category=el('span','trait-modal-category',title),dismiss=el('button','trait-modal-dismiss','×');dismiss.type='button';dismiss.setAttribute('aria-label','닫기');modalHeading.append(category,dismiss);const titleInput=el('input','trait-title'),reason=el('textarea','trait-reason'),reasonLabel=el('label','trait-reason-label','근거 · 경험 · 구체적인 사례'),actions=el('div','trait-actions'),status=el('span','trait-status'),close=el('button','trait-close','닫기'),remove=el('button','trait-remove','항목 삭제');titleInput.maxLength=80;titleInput.setAttribute('aria-label',title+' 항목 이름');reason.maxLength=800;reason.placeholder='왜 그렇게 생각하나요? 경험이나 사례를 적어보세요.';reason.setAttribute('aria-label',title+' 근거');close.type=remove.type='button';status.setAttribute('role','status');actions.append(status,remove,close);panel.append(modalHeading,titleInput,reasonLabel,reason,actions);const orderStatus=el('p','trait-order-status');orderStatus.setAttribute('role','status');box.append(heading,list,form,orderStatus,panel);host.append(box);const group={type,list,input,add,orderStatus,panel,titleInput,reason,status,selected:null};groups.push(group);
 function write(){if(!group.selected||!ready)return;const title=titleInput.value.slice(0,80);let evidence=reason.value.slice(0,800);while(JSON.stringify({title,reason:evidence}).length>1000)evidence=evidence.slice(0,-1);if(reason.value!==evidence)reason.value=evidence;update(group.selected,JSON.stringify({title,reason:evidence}));}
 titleInput.oninput=reason.oninput=write;close.onclick=dismiss.onclick=()=>closePanel(group);panel.oncancel=event=>{event.preventDefault();closePanel(group);};panel.onclick=event=>{if(event.target!==panel)return;const bounds=panel.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)closePanel(group);};remove.onclick=()=>{if(!group.selected)return;const key=group.selected;closePanel(group);update(key,'');};
 form.onsubmit=event=>{event.preventDefault();const text=input.value.trim();if(!text||!ready)return;const key='trait-'+type+'-'+crypto.randomUUID(),existing=rows(group);for(const [index,row] of existing.entries())update(positionKey(group,row),String(index));update(positionKey(group,{key}),String(existing.length));input.value='';update(key,JSON.stringify({title:text,reason:''}));input.focus();};
 }
 function openPanel(group){for(const other of groups)if(other!==group&&!other.panel.hidden)closePanel(other);group.panel.hidden=false;if(!group.panel.open)group.panel.showModal?.();group.reason.focus();}
 function closePanel(group){group.selected=null;if(group.panel.open)group.panel.close?.();group.panel.hidden=true;renderList(group);group.input.focus();}
 const accessoryKey=(kind,group,row)=>'trait-'+kind+'-'+group.type+'-'+(row.key===group.type?'legacy':row.key.slice(('trait-'+group.type+'-').length));
 const positionKey=(group,row)=>accessoryKey('position',group,row);
 const levelKey=(group,row)=>accessoryKey('level',group,row);
 const levels=['상','중','하'];
 function rating(group,row,values){
  const index=levels.indexOf(values[levelKey(group,row)]?.value);
  return index<0?2:3-index;
 }
 function levelPicker(group,row){
  const picker=el('div','trait-level');
  picker.setAttribute('role','group');
  picker.setAttribute('aria-label',(row.title||'이름 없는 항목')+' · 별점');
  picker.dataset.level=levels[3-row.score];
  for(let n=1;n<=3;n++){
   const star=el('button','trait-star',n<=row.score?'★':'☆');
   star.type='button';
   star.disabled=!ready;
   star.dataset.score=String(n);
   star.title=n+'점';
   star.setAttribute('aria-label',(row.title||'이름 없는 항목')+' · 별 '+n+'개');
   star.setAttribute('aria-pressed',String(row.score===n));
   star.onclick=()=>{
    if(!ready||!group.list.contains(picker)||row.score===n)return;
    update(levelKey(group,row),levels[3-n]);
   };
   picker.append(star);
  }
  return picker;
 }
 function rows(group,values=getValues()){return Object.entries(values).filter(([key])=>key===group.type||key.startsWith('trait-'+group.type+'-')).map(([key,data])=>parse(key,data.value)).filter(Boolean).map((row,index)=>{const saved=values[positionKey(group,row)]?.value;return {...row,score:rating(group,row,values),position:saved!==undefined&&saved!==''&&Number.isFinite(Number(saved))?Number(saved):index,index};}).sort((a,b)=>b.score-a.score||a.position-b.position||a.index-b.index);}
 function reorder(group,key,insertion){const items=rows(group),index=items.findIndex(row=>row.key===key);if(!ready||index<0)return;const score=items[index].score,first=items.findIndex(r=>r.score===score),last=first+items.filter(r=>r.score===score).length-1;const target=Math.max(first,Math.min(last,insertion));if(target===index)return;const [row]=items.splice(index,1);items.splice(target,0,row);for(const [rank,item] of items.entries())update(positionKey(group,item),String(rank));}
 function renderList(group){if(group.drag)return;
 const focused=document.activeElement;
 const focusKey=focused?.classList?.contains('trait-star')&&group.list.contains(focused)?focused.parentElement.parentElement.dataset.key:null;
 const values=getValues();
 group.list.replaceChildren();const items=rows(group,values);for(const [index,row] of items.entries()){const wrap=el('div','trait-row'),chip=el('button','trait-chip',row.title||'이름 없는 항목'),grip=el('button','trait-grip','⠿');wrap.dataset.key=row.key;chip.type=grip.type='button';chip.disabled=grip.disabled=!ready;grip.setAttribute('aria-label',row.title+' · 잡아서 순서 이동');grip.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown');chip.setAttribute('aria-expanded',String(group.selected===row.key));chip.onclick=()=>{group.selected=row.key;group.titleInput.value=row.title;group.reason.value=row.reason;renderList(group);openPanel(group);};
 grip.onpointerdown=event=>{if(!ready||(event.button!==undefined&&event.button!==0))return;event.preventDefault();const others=[...group.list.querySelectorAll('.trait-row')].filter(node=>node!==wrap).map(node=>({node,rect:node.getBoundingClientRect()}));const first=items.findIndex(r=>r.score===row.score),last=first+items.filter(r=>r.score===row.score).length-1;group.drag={first,last,id:event.pointerId,start:event.clientY,moved:false,insertion:index,others};group.cancelDrag=()=>finish(null,true);grip.setPointerCapture?.(event.pointerId);wrap.classList.add('trait-dragging');};
 grip.onpointermove=event=>{const drag=group.drag;if(!drag||event.pointerId!==drag.id)return;const dy=event.clientY-drag.start;if(!drag.moved&&Math.abs(dy)<5)return;drag.moved=true;wrap.style.transform='translateY('+dy+'px)';drag.insertion=Math.max(drag.first,Math.min(drag.last,drag.others.filter(item=>event.clientY>(item.rect.top+item.rect.bottom)/2).length));for(const item of drag.others)item.node.classList.remove('trait-drop-before','trait-drop-after');if(drag.insertion===index)return;const target=drag.others[drag.insertion];if(target)target.node.classList.add('trait-drop-before');else drag.others.at(-1)?.node.classList.add('trait-drop-after');};
 const finish=(event,cancel=false)=>{const drag=group.drag;if(!drag||(event&&event.pointerId!==drag.id))return;group.drag=null;group.cancelDrag=null;wrap.style.transform='';wrap.classList.remove('trait-dragging');for(const item of drag.others)item.node.classList.remove('trait-drop-before','trait-drop-after');if(grip.hasPointerCapture?.(drag.id))grip.releasePointerCapture(drag.id);if(!cancel&&drag.moved)reorder(group,row.key,drag.insertion);renderList(group);};grip.onpointerup=event=>finish(event);grip.onpointercancel=event=>finish(event,true);grip.onlostpointercapture=event=>finish(event,true);grip.onkeydown=event=>{if(!['ArrowUp','ArrowDown'].includes(event.key)||!ready)return;event.preventDefault();reorder(group,row.key,index+(event.key==='ArrowDown'?1:-1));[...group.list.querySelectorAll('.trait-row')].find(node=>node.dataset.key===row.key)?.querySelector('.trait-grip').focus();};const picker=levelPicker(group,row);
 wrap.append(grip,picker,chip);
 group.list.append(wrap);
 if(focusKey===row.key)picker.children[Number(focused.dataset.score)-1].focus({preventScroll:true});
 }if(!items.length)group.list.append(el('p','trait-empty','나를 설명하는 항목을 하나씩 더해보세요.'));}
 function render(store,loaded){if(owner!==store){owner=store;for(const group of groups){group.cancelDrag?.();group.selected=null;if(group.panel.open)group.panel.close?.();group.panel.hidden=true;group.titleInput.value=group.reason.value=group.input.value='';}}ready=!!store&&loaded;for(const group of groups){renderList(group);const values=getValues();
 const positions=Object.entries(values).filter(([key])=>key.startsWith('trait-position-'+group.type+'-')).map(([,value])=>value);
 const ratings=Object.entries(values).filter(([key])=>key.startsWith('trait-level-'+group.type+'-')).map(([,value])=>value);
 const failed=ratings.some(data=>data.error);
 group.orderStatus.textContent=failed?'별점 저장에 실패했어요. 다시 저장해 주세요.':positions.some(data=>data.error)?'순서 저장 실패 · 다시 이동하면 재시도합니다':ratings.some(data=>data.dirty||data.saving)?'별점 저장 중…':positions.some(data=>data.dirty||data.saving)?'순서 저장 중…':'';
 if(failed){
  const retry=el('button','trait-level-retry','다시 저장');
  retry.type='button';
  retry.onclick=()=>{for(const row of rows(group)){const key=levelKey(group,row),data=getValues()[key];if(ready&&data?.error)update(key,data.value);}};
  group.orderStatus.append(retry);
 }
 group.input.disabled=group.add.disabled=group.titleInput.disabled=group.reason.disabled=!ready;const data=getValues()[group.selected];group.status.textContent=data?.error?'저장 실패 · 입력을 수정하면 다시 저장합니다':data?.saving?'저장 중…':data?.dirty?'저장 대기 중':group.selected?'저장됨':'';}}
 return {render};
}
