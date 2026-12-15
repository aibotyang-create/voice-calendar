function legacy(uid){
  const read=(key,fallback)=>JSON.parse(localStorage.getItem('ideas:'+uid+':'+key)||'null')??fallback;
  const items=read('idea-bank-1',[]),domains=read('idea-domains-v1',[]),positions=read('idea-board-positions-v1',{}),review=read('idea-review-v1',{});
  return items.length||domains.length||Object.keys(positions).length||Object.keys(review).length?{items,domains,positions,review}:null;
}
export function makeIdeaView(host,getStore){
  let owner,frame,version=0,pending=false,stop,dirty=false,loading=false,reload=false,timer,reconnect;
  const layout=document.createElement('style');
  layout.textContent=`
    body[data-page="ideas"] .shell{height:100dvh;min-height:0;display:flex;flex-direction:column;background:white}
    body[data-page="ideas"] .shell>header,body[data-page="ideas"] .global-cloud-bar{flex:none}
    body[data-page="ideas"] .shell>footer{display:none}
    body[data-page="ideas"] .shell main{padding:0!important;margin:0!important;width:100%;max-width:none;min-height:0;flex:1;background:white}
    .workspace-view.ideas-view{height:100%;position:relative;background:white}
    .ideas-view>iframe{display:block;width:100%;height:100%;border:0;background:white}
    .ideas-view>.idea-status{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);z-index:2;background:#fff;border-radius:8px;padding:5px 10px;margin:0;font-size:12px}
    .ideas-view>.idea-status:disabled{pointer-events:none;opacity:.85}
    body.ideas-wide{overflow:hidden}
    body.ideas-wide .ideas-view{position:fixed;inset:0;z-index:10000;width:100vw;height:100dvh}
    body.ideas-wide .idea-status:disabled{display:none}
    @media(max-width:820px){.ideas-view>.idea-status:disabled{display:none}}
  `;
  document.head.append(layout);
  let native=false;
  function expand(on){
    document.body.classList.toggle('ideas-wide',on);
    frame?.contentWindow?.updateMapMode?.(on);
    if(on && document.fullscreenEnabled && !document.fullscreenElement){
      native=true;
      document.documentElement.requestFullscreen().catch(()=>{native=false});
    }else if(!on&&native&&document.fullscreenElement===document.documentElement){
      native=false;
      document.exitFullscreen().catch(()=>{});
    }
  }
  document.addEventListener('fullscreenchange',()=>{
    if(native&&!document.fullscreenElement){native=false;expand(false)}
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&document.body.classList.contains('ideas-wide'))expand(false);
  });
  const closeWide=()=>{if(document.body.classList.contains('ideas-wide'))expand(false)};
  const note=document.createElement('p'),status=document.createElement('button');
  note.className='card';
  status.className='text-button idea-status';
  status.setAttribute('aria-live','polite');
  function show(text,action){
    status.textContent=text;
    status.disabled=!action;
    status.onclick=action||null;
    status.style.color=action?'#a04527':'#526786';
  }
  function reset(){
    closeWide();
    version++;
    stop?.();stop=null;owner=null;frame=null;
    pending=dirty=loading=reload=false;clearTimeout(timer);reconnect=null;
    host.replaceChildren();
  }
  function sync(){
    if(host.hidden)closeWide();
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
      const key='idea-pending:v1:'+store.ideaUserId;
      let draft=null,writing='',tries=0,ignored=new Set(),buffered=true;
      try{draft=JSON.parse(sessionStorage.getItem(key))}catch{}
      function checkpoint(){
        try{
          if(draft)sessionStorage.setItem(key,JSON.stringify(draft));
          else sessionStorage.removeItem(key);
          buffered=true;
        }catch{buffered=false}
      }
      if(draft?.id===revision){draft=null;checkpoint()}
      if(draft){
        if(!draft.id||!Array.isArray(draft.board?.items))throw Error('invalid-draft');
        if(draft.previous===revision)draft.base=revision;
        board=structuredClone(draft.board);dirty=true;
      }
      const refresh=()=>{reset();sync()};
      function conflict(){
        reload=true;clearTimeout(timer);
        show(dirty?'다른 기기에서 변경됨 · 백업 후 계정 내용 열기':'다른 기기에서 변경됨 · 최신 내용 열기',()=>{
          if(dirty&&!confirm('미저장 변경을 버리고 계정 내용을 열까요? 필요하면 먼저 설정에서 백업을 받아주세요.'))return;
          if(dirty){draft=null;checkpoint()}
          refresh();
        });
      }
      function retry(){
        if(!active()||pending||!draft||reload)return;
        tries=0;flush();
      }
      function failure(error){
        const code=String(error.code||'').replace(/^firestore\//,'');
        if(error.message==='conflict'){conflict();return}
        const secure=code==='permission-denied'||code==='unauthenticated';
        const oversized=error.message==='too-large';
        const reason=oversized?'계정 저장 용량 초과':secure?'로그인 또는 앱 잠금 확인 필요':
          navigator.onLine===false?'인터넷 연결 끊김':({
           unavailable:'저장 서버 연결 지연','deadline-exceeded':'저장 응답 시간 초과',
           aborted:'동시 저장으로 중단','resource-exhausted':'저장 요청 한도 초과'
          })[code]||'계정 저장 실패 ('+(/^[a-z-]{1,40}$/.test(code)?code:'unknown')+')';
        if(!oversized&&!secure&&tries<3&&navigator.onLine!==false){
          const delay=[2000,5000,12000][tries++];
          show(reason+' · 자동 재시도 중 ('+tries+'/3)',retry);
          timer=setTimeout(flush,delay);
        }else{
          show(reason+(buffered?' · 미저장':' · 백업 필요')+' · 다시 시도',retry);
        }
      }
      async function flush(){
        if(pending||!draft||reload||!active())return;
        clearTimeout(timer);
        pending=true;
        const next=draft;
        writing=next.id;
        show('계정에 저장 중…');
        try{
          await store.writeIdeas(next.board,next.base,next.id,next.previous);
          if(!active())return;
          ignored.add(revision);revision=next.id;
          if(draft===next)draft=null;
          else{draft.base=revision;draft.previous=null}
          checkpoint();
          dirty=!!draft;tries=0;
          if(!dirty&&!reload)show('계정에 저장됨');
        }catch(e){
          if(active())failure(e);
        }finally{
          if(active()){
            pending=false;writing='';
            if(draft&&draft!==next&&!reload&&revision===next.id)flush();
          }
        }
      }
      reconnect=retry;
      frame=document.createElement('iframe');
      frame.title='Idea Archieve';
      frame.ideaSession={expand,board:board||{items:[],domains:[],positions:{},review:{}},save(value){
        if(seq!==version)throw Error('session');
        const previous=writing||draft?.previous||draft?.id||null;
        draft={id:crypto.randomUUID(),previous,base:revision,board:structuredClone(value)};
        dirty=true;checkpoint();
        if(!active()){show('연결 만료 · 로그인 후 저장을 재개합니다',sync);return}
        if(reload)conflict();else retry();
      }};
      show(revision?'계정에서 불러옴':'계정에 자동 저장');
      frame.srcdoc=html;
      host.replaceChildren(status,frame);
      if(draft){
        if(draft.base!==revision)conflict();
        else flush();
      }
      stop=store.watchIdeas(id=>{
        if(!active()||id===revision||id===writing||ignored.has(id))return;
        if(draft&&(draft.id===id||draft.previous===id)){retry();return}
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
  window.addEventListener('online',()=>reconnect?.());
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
  document.addEventListener('ai-calendar:workspace-expired',reset);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pageshow',sync);
  setInterval(()=>{if(owner&&!getStore())sync()},10000);
  return sync;
}
