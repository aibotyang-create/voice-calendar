function legacy(uid){
  const read=(key,fallback)=>JSON.parse(localStorage.getItem('ideas:'+uid+':'+key)||'null')??fallback;
  const items=read('idea-bank-1',[]),domains=read('idea-domains-v1',[]),positions=read('idea-board-positions-v1',{}),review=read('idea-review-v1',{});
  return items.length||domains.length||Object.keys(positions).length||Object.keys(review).length?{items,domains,positions,review}:null;
}
export function makeIdeaView(host,getStore){
  let owner,frame,version=0,pending=false,stop,dirty=false,loading=false,reload=false,failed=false;
  const note=document.createElement('p'),status=document.createElement('button');
  note.className='card';
  status.className='text-button';
  status.style.cssText='display:block;margin:0 6px 5px auto;font-size:12px';
  status.setAttribute('aria-live','polite');
  function show(text,action){
    status.textContent=text;
    status.disabled=!action;
    status.onclick=action||null;
    status.style.color=action?'#a04527':'#526786';
  }
  function reset(){
    version++;
    stop?.();stop=null;owner=null;frame=null;
    pending=dirty=loading=reload=failed=false;
    host.replaceChildren();
  }
  function sync(){
    const store=getStore();
    if(owner&&owner!==store)reset();
    if(host.hidden||document.body.dataset.page!=='ideas')return;
    if(!store){
      note.textContent='로그인 후 앱 잠금을 해제하면 아이디어를 볼 수 있어요.';
      host.replaceChildren(note);return;
    }
    if(frame||loading)return;
    owner=store;loading=true;
    const seq=++version;
    const active=()=>seq===version&&owner===getStore();
    note.textContent='계정에서 아이디어를 불러오는 중…';
    host.replaceChildren(note);
    Promise.all([fetch('/idea-bank.txt',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.text()}),store.readIdeas()]).then(async ([html,result])=>{
      if(!active())return;
      let {revision,board}=result;
      if(!board){
        let old;
        try{old=legacy(store.ideaUserId)}catch(e){if(e.name!=='SecurityError')throw e}
        if(old){
          const id=crypto.randomUUID();
          await store.writeIdeas(old,'',id);
          if(!active())return;
          const migrated=await store.readIdeas();
          if(migrated.revision!==id||JSON.stringify(migrated.board)!==JSON.stringify(old))throw Error('migration');
          revision=id;board=migrated.board;
          for(const key of ['idea-bank-1','idea-domains-v1','idea-board-positions-v1','idea-review-v1']){
            try{localStorage.removeItem('ideas:'+store.ideaUserId+':'+key)}catch{}
          }
        }
      }
      if(!active())return;
      loading=false;
      if(host.hidden)return;
      if(!html.startsWith('<!doctype html>')||!html.includes('frameElement.ideaSession'))throw Error('template');
      let queued=null,writing='',ignored=new Set();
      const refresh=()=>{reset();sync()};
      function conflict(){
        reload=true;
        show(dirty?'다른 기기에서 변경됨 · 현재 작업을 백업한 뒤 계정 내용 다시 열기':'다른 기기에서 변경됨 · 최신 내용 열기',()=>{
          if(!dirty||confirm('현재 화면에서 저장되지 않은 변경이 사라집니다. 백업을 받으셨나요?'))refresh();
        });
      }
      async function flush(){
        if(pending||!queued||reload||!active())return;
        pending=true;
        const next=queued;queued=null;
        writing=crypto.randomUUID();
        show('계정에 저장 중…');
        try{
          await store.writeIdeas(next,revision,writing);
          if(!active())return;
          ignored.add(revision);revision=writing;
          dirty=!!queued;failed=false;
          if(!dirty&&!reload)show('계정에 저장됨');
        }catch(e){
          if(!active())return;
          queued??=next;failed=true;
          if(e.message==='conflict')conflict();
          else show(e.message==='too-large'?'저장 용량 초과 · 백업을 받아주세요':'계정 저장 실패 · 다시 시도',flush);
        }finally{
          if(active()){writing='';pending=false;if(!failed&&queued)flush()}
        }
      }
      frame=document.createElement('iframe');
      frame.title='Idea Archieve';
      frame.style.cssText='display:block;width:100%;height:calc(100dvh - 150px);min-height:570px;border:0;background:white;border-radius:14px';
      frame.ideaSession={board:board||{items:[],domains:[],positions:{},review:{}},save(value){
        if(!active())throw Error('session');
        dirty=true;queued=structuredClone(value);
        if(reload)conflict();else flush();
      }};
      show(revision?'계정에서 불러옴':'계정에 자동 저장');
      frame.srcdoc=html;
      host.replaceChildren(status,frame);
      stop=store.watchIdeas(id=>{
        if(!active()||id===revision||id===writing||ignored.has(id))return;
        if(!dirty&&!pending&&!host.hidden&&!frame.contentDocument?.querySelector('dialog[open],input:focus,textarea:focus:not(:placeholder-shown),.draggingBox'))refresh();
        else conflict();
      },()=>{if(active()&&!dirty)show('계정 연결 확인 · 다시 불러오기',refresh)});
    }).catch(()=>{
      if(seq!==version)return;
      reset();
      show('계정에서 아이디어를 불러오지 못했어요 · 다시 시도',sync);
      host.replaceChildren(status);
    });
  }
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
  document.addEventListener('ai-calendar:workspace-expired',reset);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pageshow',sync);
  setInterval(()=>{if(owner&&!getStore())sync()},10000);
  return sync;
}
